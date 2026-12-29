import { ClientSession, Types } from "mongoose";
import { AppError } from "../../../errors/AppError";
import { HttpStatus } from "../../../constants/http-status";
import {
  CURRENT_SUBSCRIPTION_STATUSES,
  SubscriptionStatus,
} from "../../../constants/platform";
import Subscription, {
  SubscriptionDocument,
} from "../models/Subscription.model";
import Payment from "../models/Payment.model";
import Company from "../../companies/models/Company.model";
import CompanyRepository from "../../companies/repositories/CompanyRepository";
import BillingPeriodService from "./BillingPeriodService";
import PlatformAuditService from "./PlatformAuditService";
import { PaymentStatus } from "../../../constants/platform";

const STATUS_WRITE_MAX_ATTEMPTS = 4;

class SubscriptionService {
  public async findCurrentByCompanyId(
    companyId: string,
    session?: ClientSession,
  ): Promise<SubscriptionDocument | null> {
    if (!Types.ObjectId.isValid(companyId)) {
      return null;
    }

    const query = Subscription.findOne({
      companyId,
      status: { $in: CURRENT_SUBSCRIPTION_STATUSES },
    });

    if (session) {
      query.session(session);
    }

    return query;
  }

  public async findLatestCancelled(
    companyId: string,
    session?: ClientSession,
  ): Promise<SubscriptionDocument | null> {
    if (!Types.ObjectId.isValid(companyId)) {
      return null;
    }

    const query = Subscription.findOne({
      companyId,
      status: SubscriptionStatus.CANCELLED,
    }).sort({ updatedAt: -1 });

    if (session) {
      query.session(session);
    }

    return query;
  }

  public async findForAccess(
    companyId: string,
    session?: ClientSession,
  ): Promise<SubscriptionDocument | null> {
    const current = await this.findCurrentByCompanyId(companyId, session);
    if (current) {
      return current;
    }
    return this.findLatestCancelled(companyId, session);
  }

  public async isFounderIneligible(
    companyId: string,
    subscriptionId: string,
    session?: ClientSession,
  ): Promise<boolean> {
    const cancelledQuery = Subscription.exists({
      companyId,
      status: SubscriptionStatus.CANCELLED,
    });
    if (session) {
      cancelledQuery.session(session);
    }
    if (await cancelledQuery) {
      return true;
    }

    const currentQuery = Subscription.findById(subscriptionId).select(
      "founderEligible",
    );
    if (session) {
      currentQuery.session(session);
    }
    const current = await currentQuery;
    return current?.founderEligible === false;
  }

  public async createCurrent(input: {
    companyId: string;
    status: SubscriptionStatus;
    timezone: string;
  }): Promise<SubscriptionDocument> {
    try {
      return await Subscription.create({
        companyId: input.companyId,
        status: input.status,
        timezone: input.timezone,
        founder: false,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
      ) {
        throw new AppError(
          "Já existe uma assinatura vigente para esta empresa.",
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  public async hasConfirmedPayment(
    companyId: string,
    session?: ClientSession,
  ): Promise<boolean> {
    const query = Payment.exists({
      companyId,
      status: PaymentStatus.CONFIRMED,
    });
    if (session) {
      query.session(session);
    }
    return Boolean(await query);
  }

  public async hadPreviousPaidContract(
    companyId: string,
    session?: ClientSession,
  ): Promise<boolean> {
    const cancelledQuery = Subscription.find({
      companyId,
      status: SubscriptionStatus.CANCELLED,
    }).select("_id");
    if (session) {
      cancelledQuery.session(session);
    }
    const cancelled = await cancelledQuery;

    if (cancelled.length === 0) {
      return false;
    }

    const paymentQuery = Payment.exists({
      companyId,
      subscriptionId: { $in: cancelled.map((item) => item._id) },
      status: PaymentStatus.CONFIRMED,
    });
    if (session) {
      paymentQuery.session(session);
    }
    return Boolean(await paymentQuery);
  }

  public async evaluateAndPersistStatus(
    subscription: SubscriptionDocument,
    now: Date = new Date(),
    session?: ClientSession,
  ): Promise<SubscriptionDocument> {
    let current = await this.reloadSubscription(subscription._id, session);
    if (!current) {
      return subscription;
    }

    for (let attempt = 1; attempt <= STATUS_WRITE_MAX_ATTEMPTS; attempt += 1) {
      if (current.status === SubscriptionStatus.CANCELLED) {
        return current;
      }

      if (
        current.cancelEffectiveAt &&
        current.cancelEffectiveAt.getTime() <= now.getTime()
      ) {
        if (session) {
          await CompanyRepository.touchAccessSerialization(
            current.companyId,
            session,
          );
        } else {
          await Company.updateOne(
            { _id: current.companyId, deletedAt: null },
            { $currentDate: { updatedAt: true } },
          );
        }

        const cancelled = await Subscription.findOneAndUpdate(
          { _id: current._id, status: current.status },
          { status: SubscriptionStatus.CANCELLED },
          { returnDocument: "after", session },
        );
        if (cancelled) {
          await PlatformAuditService.record(
            {
              actorKind: "platform_administrator",
              companyId: cancelled.companyId.toString(),
              operation: "PLATFORM_SUBSCRIPTION_CANCEL_EFFECTIVE",
              after: {
                subscriptionId: cancelled._id.toString(),
                cancelEffectiveAt: cancelled.cancelEffectiveAt,
                status: cancelled.status,
              },
            },
            session,
          );
          return cancelled;
        }
        const reloaded = await this.reloadSubscription(current._id, session);
        if (!reloaded) {
          return current;
        }
        current = reloaded;
        continue;
      }

      const decision = this.decideStatus(current, now);
      if (
        decision.nextStatus === current.status &&
        ((decision.graceEndsAt?.getTime() ?? null) ===
          (current.graceEndsAt?.getTime() ?? null))
      ) {
        return current;
      }

      const updated = await Subscription.findOneAndUpdate(
        {
          _id: current._id,
          status: current.status,
          currentPeriodStart: current.currentPeriodStart ?? null,
          currentPeriodEnd: current.currentPeriodEnd ?? null,
          trialEndsAt: current.trialEndsAt ?? null,
        },
        {
          status: decision.nextStatus,
          graceEndsAt: decision.graceEndsAt,
        },
        { returnDocument: "after", session },
      );

      if (updated) {
        return updated;
      }

      const reloaded = await this.reloadSubscription(current._id, session);
      if (!reloaded) {
        return current;
      }
      current = reloaded;
    }

    return current;
  }

  public async evaluateCurrentByCompanyId(
    companyId: string,
    now: Date = new Date(),
  ): Promise<SubscriptionDocument | null> {
    const current = await this.findCurrentByCompanyId(companyId);
    if (!current) {
      return null;
    }
    return this.evaluateAndPersistStatus(current, now);
  }

  public async evaluateAllCurrent(now: Date = new Date()): Promise<number> {
    const subscriptions = await Subscription.find({
      status: { $in: CURRENT_SUBSCRIPTION_STATUSES },
    }).select("_id status");
    let updated = 0;
    for (const subscription of subscriptions) {
      const before = subscription.status;
      const after = await this.evaluateAndPersistStatus(subscription, now);
      if (after.status !== before) {
        updated += 1;
      }
    }
    return updated;
  }

  public async listForPlatform() {
    await this.evaluateAllCurrent();
    const subscriptions = await Subscription.find({
      status: { $in: [...CURRENT_SUBSCRIPTION_STATUSES, SubscriptionStatus.CANCELLED] },
    }).sort({ updatedAt: -1 });

    const companyIds = subscriptions.map((item) => item.companyId);
    const companies = await Company.find({ _id: { $in: companyIds } }).select(
      "name country isActive",
    );
    const companyById = new Map(
      companies.map((company) => [company._id.toString(), company]),
    );

    return subscriptions.map((subscription) => {
      const company = companyById.get(subscription.companyId.toString());
      return {
        id: subscription._id.toString(),
        companyId: subscription.companyId.toString(),
        companyName: company?.name ?? null,
        country: subscription.country ?? company?.country ?? null,
        status: subscription.status,
        timezone: subscription.timezone,
        trialStartedAt: subscription.trialStartedAt ?? null,
        trialEndsAt: subscription.trialEndsAt ?? null,
        currentPeriodStart: subscription.currentPeriodStart ?? null,
        currentPeriodEnd: subscription.currentPeriodEnd ?? null,
        graceEndsAt: subscription.graceEndsAt ?? null,
        agreedAmount: subscription.agreedAmount ?? null,
        currency: subscription.currency ?? null,
        priceKind: subscription.priceKind ?? null,
        founder: subscription.founder,
        cancellationRequestedAt: subscription.cancellationRequestedAt ?? null,
        cancelEffectiveAt: subscription.cancelEffectiveAt ?? null,
      };
    });
  }

  private decideStatus(
    subscription: SubscriptionDocument,
    now: Date,
  ): { nextStatus: SubscriptionStatus; graceEndsAt: Date | null } {
    const timezone = subscription.timezone;
    let nextStatus = subscription.status;
    let graceEndsAt = subscription.graceEndsAt ?? null;

    if (subscription.status === SubscriptionStatus.PAST_DUE) {
      if (
        subscription.trialEndsAt &&
        now.getTime() < subscription.trialEndsAt.getTime()
      ) {
        nextStatus = SubscriptionStatus.TRIALING;
        graceEndsAt = null;
      } else if (
        subscription.currentPeriodEnd &&
        subscription.currentPeriodEnd.getTime() > now.getTime()
      ) {
        nextStatus = SubscriptionStatus.ACTIVE;
        graceEndsAt = BillingPeriodService.graceEndsAt(
          subscription.currentPeriodEnd,
          timezone,
        );
      }
    }

    if (
      subscription.status === SubscriptionStatus.TRIALING &&
      subscription.trialEndsAt &&
      now.getTime() >= subscription.trialEndsAt.getTime()
    ) {
      const paidThroughTrial =
        subscription.currentPeriodStart &&
        subscription.currentPeriodEnd &&
        subscription.currentPeriodStart.getTime() <=
          subscription.trialEndsAt.getTime() &&
        subscription.currentPeriodEnd.getTime() > now.getTime();

      if (paidThroughTrial) {
        nextStatus = SubscriptionStatus.ACTIVE;
        graceEndsAt = BillingPeriodService.graceEndsAt(
          subscription.currentPeriodEnd!,
          timezone,
        );
      } else {
        nextStatus = SubscriptionStatus.PAST_DUE;
        graceEndsAt = BillingPeriodService.graceEndsAt(
          subscription.trialEndsAt,
          timezone,
        );
      }
    }

    if (
      (subscription.status === SubscriptionStatus.ACTIVE ||
        nextStatus === SubscriptionStatus.ACTIVE) &&
      subscription.currentPeriodEnd &&
      now.getTime() >= subscription.currentPeriodEnd.getTime()
    ) {
      nextStatus = SubscriptionStatus.PAST_DUE;
      graceEndsAt = BillingPeriodService.graceEndsAt(
        subscription.currentPeriodEnd,
        timezone,
      );
    }

    return { nextStatus, graceEndsAt };
  }

  private async reloadSubscription(
    subscriptionId: Types.ObjectId,
    session?: ClientSession,
  ): Promise<SubscriptionDocument | null> {
    const query = Subscription.findById(subscriptionId);
    if (session) {
      query.session(session);
    }
    return query;
  }
}

export default new SubscriptionService();
