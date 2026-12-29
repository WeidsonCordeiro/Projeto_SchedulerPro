import { Types } from "mongoose";
import Company from "../../companies/models/Company.model";
import Payment from "../models/Payment.model";
import Subscription, { SubscriptionDocument } from "../models/Subscription.model";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { PaymentStatus, SubscriptionStatus } from "../../../constants/platform";
import { Role } from "../../../constants/roles";
import { withCompanyLifecycleTransaction } from "../../companies/services/company-lifecycle-transaction";
import CompanyRepository from "../../companies/repositories/CompanyRepository";
import PlatformAuditService from "./PlatformAuditService";
import SubscriptionService from "./SubscriptionService";
import { resolveCancellationEffectiveAt } from "./cancellation-date";

function toResponse(row: SubscriptionDocument) {
  return {
    id: row._id.toString(),
    companyId: row.companyId.toString(),
    status: row.status,
    cancellationRequestedAt: row.cancellationRequestedAt ?? null,
    cancelEffectiveAt: row.cancelEffectiveAt ?? null,
    currentPeriodStart: row.currentPeriodStart ?? null,
    currentPeriodEnd: row.currentPeriodEnd ?? null,
    immediate: row.status === SubscriptionStatus.CANCELLED,
  };
}

class SubscriptionCancellationService {
  public async request(input: {
    companyId: string;
    tenantCompanyId: string;
    userId: string;
    role: string;
  }) {
    if (input.companyId !== input.tenantCompanyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (input.role !== Role.OWNER) {
      throw new AppError(HttpMessages.USER_NOT_PERMISSION, HttpStatus.FORBIDDEN);
    }
    if (!Types.ObjectId.isValid(input.companyId)) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const company = await Company.findOne({
      _id: input.companyId,
      deletedAt: null,
    });
    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const updated = await withCompanyLifecycleTransaction(async (session) => {
      const locked = await CompanyRepository.touchAccessSerialization(
        company._id,
        session,
      );
      if (!locked) {
        throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
      }

      const current = await SubscriptionService.findCurrentByCompanyId(
        input.companyId,
        session,
      );
      if (!current) {
        const cancelled = await SubscriptionService.findLatestCancelled(
          input.companyId,
          session,
        );
        if (cancelled) {
          return cancelled;
        }
        throw new AppError(
          HttpMessages.SUBSCRIPTION_NOT_CANCELLABLE,
          HttpStatus.CONFLICT,
        );
      }

      if (current.cancellationRequestedAt && current.cancelEffectiveAt) {
        return current;
      }

      const payments = await Payment.find({
        subscriptionId: current._id,
        status: PaymentStatus.CONFIRMED,
      }).session(session);

      const decision = resolveCancellationEffectiveAt({
        now: new Date(),
        subscriptionPeriodEnd: current.currentPeriodEnd ?? null,
        confirmedPayments: payments.map((payment) => ({
          periodStart: payment.periodStart ?? null,
          periodEnd: payment.periodEnd ?? null,
        })),
      });

      if (!decision.ok) {
        throw new AppError(
          HttpMessages.SUBSCRIPTION_CANCEL_INCONSISTENT,
          HttpStatus.CONFLICT,
        );
      }

      const requestedAt = new Date();
      const nextStatus = decision.immediate
        ? SubscriptionStatus.CANCELLED
        : current.status;

      const saved = await Subscription.findOneAndUpdate(
        {
          _id: current._id,
          status: current.status,
          cancellationRequestedAt: null,
        },
        {
          cancellationRequestedAt: requestedAt,
          cancelEffectiveAt: decision.cancelEffectiveAt,
          status: nextStatus,
        },
        { session, returnDocument: "after" },
      );

      if (!saved) {
        const raced = await Subscription.findById(current._id).session(session);
        if (raced?.cancellationRequestedAt) {
          return raced;
        }
        throw new AppError(
          HttpMessages.SUBSCRIPTION_CANCEL_EXISTS,
          HttpStatus.CONFLICT,
        );
      }

      await PlatformAuditService.record(
        {
          actorId: input.userId,
          actorKind: "tenant_user",
          companyId: input.companyId,
          operation: "PLATFORM_SUBSCRIPTION_CANCEL_REQUESTED",
          after: {
            subscriptionId: saved._id.toString(),
            cancellationRequestedAt: saved.cancellationRequestedAt,
            cancelEffectiveAt: saved.cancelEffectiveAt,
            immediate: decision.immediate,
          },
        },
        session,
      );

      if (decision.immediate) {
        await PlatformAuditService.record(
          {
            actorId: input.userId,
            actorKind: "tenant_user",
            companyId: input.companyId,
            operation: "PLATFORM_SUBSCRIPTION_CANCEL_EFFECTIVE",
            after: {
              subscriptionId: saved._id.toString(),
              cancelEffectiveAt: saved.cancelEffectiveAt,
              status: saved.status,
            },
          },
          session,
        );
      }

      return saved;
    });

    return toResponse(updated);
  }
}

export default new SubscriptionCancellationService();
