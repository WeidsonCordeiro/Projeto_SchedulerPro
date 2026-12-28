import { createHash } from "crypto";
import { Types } from "mongoose";
import Payment, { PaymentDocument } from "../models/Payment.model";
import Subscription from "../models/Subscription.model";
import Company from "../../companies/models/Company.model";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import {
  CommercialCountry,
  PaymentStatus,
  PriceKind,
  SubscriptionStatus,
} from "../../../constants/platform";
import { Role } from "../../../constants/roles";
import { withCompanyLifecycleTransaction } from "../../companies/services/company-lifecycle-transaction";
import SubscriptionService from "./SubscriptionService";
import PriceBookService from "./PriceBookService";
import FounderPricingService from "./FounderPricingService";
import BillingPeriodService from "./BillingPeriodService";
import PlatformAuditService from "./PlatformAuditService";
import CommercialNotificationService from "./CommercialNotificationService";
import Logger from "../../../providers/logger";
import {
  currencyForCountry,
  isPaymentMethodAllowed,
} from "./commercial-market";

class PaymentService {
  public async getBillingForCompany(input: {
    companyId: string;
    tenantCompanyId: string;
  }) {
    this.assertSameTenant(input.companyId, input.tenantCompanyId);
    const company = await this.requireCommercialCompany(input.companyId);
    const subscription = await SubscriptionService.evaluateCurrentByCompanyId(
      input.companyId,
    );

    if (!subscription) {
      throw new AppError(
        HttpMessages.COMMERCIAL_DATA_MISSING,
        HttpStatus.CONFLICT,
      );
    }

    const price = await PriceBookService.findActiveByCountry(
      company.country as CommercialCountry,
    );
    const payments = await this.listPaymentsForCompany(input.companyId);
    const confirmed = payments.some(
      (payment) => payment.status === PaymentStatus.CONFIRMED,
    );

    return {
      companyId: company._id.toString(),
      country: company.country,
      currency: currencyForCountry(company.country),
      subscription: {
        id: subscription._id.toString(),
        status: subscription.status,
        trialStartedAt: subscription.trialStartedAt ?? null,
        trialEndsAt: subscription.trialEndsAt ?? null,
        currentPeriodStart: subscription.currentPeriodStart ?? null,
        currentPeriodEnd: subscription.currentPeriodEnd ?? null,
        graceEndsAt: subscription.graceEndsAt ?? null,
        agreedAmount: subscription.agreedAmount ?? null,
        priceKind: subscription.priceKind ?? null,
        founder: subscription.founder,
      },
      proposal:
        !confirmed && price
          ? {
              founderAmount: price.founderAmount,
              standardAmount: price.standardAmount,
              currency: price.currency,
            }
          : null,
      payments,
    };
  }

  public async listForCompany(input: {
    companyId: string;
    tenantCompanyId: string;
  }) {
    this.assertSameTenant(input.companyId, input.tenantCompanyId);
    await this.requireCommercialCompany(input.companyId);
    return this.listPaymentsForCompany(input.companyId);
  }

  public async listForPlatform(status?: string) {
    const filter: Record<string, unknown> = {};
    if (status) {
      if (!Object.values(PaymentStatus).includes(status as PaymentStatus)) {
        throw new AppError(HttpMessages.PAYMENT_INVALID, HttpStatus.BAD_REQUEST);
      }
      filter.status = status;
    }

    const payments = await Payment.find(filter).sort({ submittedAt: -1 });
    return payments.map((payment) => this.toResponse(payment));
  }

  public async submitByOwner(input: {
    companyId: string;
    tenantCompanyId: string;
    userId: string;
    role: string;
    method: string;
    reference?: string;
    idempotencyKey: string;
    currency?: string;
    amount?: number;
  }) {
    this.assertSameTenant(input.companyId, input.tenantCompanyId);
    if (input.role !== Role.OWNER) {
      throw new AppError(
        HttpMessages.USER_NOT_PERMISSION,
        HttpStatus.FORBIDDEN,
      );
    }

    return this.submit({
      companyId: input.companyId,
      submittedBy: input.userId,
      actorKind: "tenant_user",
      method: input.method,
      reference: input.reference,
      idempotencyKey: input.idempotencyKey,
      currency: input.currency,
      amount: input.amount,
    });
  }

  public async registerByAdministrator(input: {
    companyId: string;
    administratorId: string;
    method: string;
    reference?: string;
    idempotencyKey: string;
    note?: string;
    currency?: string;
    amount?: number;
  }) {
    const submitted = await this.submit({
      companyId: input.companyId,
      submittedBy: input.administratorId,
      actorKind: "platform_administrator",
      method: input.method,
      reference: input.reference,
      idempotencyKey: input.idempotencyKey,
      currency: input.currency,
      amount: input.amount,
    });

    return this.confirm({
      paymentId: submitted.id,
      administratorId: input.administratorId,
      note: input.note,
    });
  }

  public async confirm(input: {
    paymentId: string;
    administratorId: string;
    note?: string;
  }) {
    if (!Types.ObjectId.isValid(input.paymentId)) {
      throw new AppError(HttpMessages.PAYMENT_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const existing = await Payment.findById(input.paymentId);
    if (!existing) {
      throw new AppError(HttpMessages.PAYMENT_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (existing.status === PaymentStatus.CONFIRMED) {
      return this.toResponse(existing);
    }
    if (existing.status !== PaymentStatus.SUBMITTED) {
      throw new AppError(
        HttpMessages.PAYMENT_CONFIRMATION_REFUSED,
        HttpStatus.CONFLICT,
      );
    }

    const confirmedAt = new Date();
    const result = await withCompanyLifecycleTransaction(async (session) => {
      const payment = await Payment.findById(input.paymentId).session(session);
      if (!payment) {
        throw new AppError(HttpMessages.PAYMENT_NOT_FOUND, HttpStatus.NOT_FOUND);
      }
      if (payment.status === PaymentStatus.CONFIRMED) {
        return payment;
      }
      if (payment.status !== PaymentStatus.SUBMITTED) {
        throw new AppError(
          HttpMessages.PAYMENT_CONFIRMATION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      const company = await Company.findOne({
        _id: payment.companyId,
        deletedAt: null,
      }).session(session);
      if (!company?.country) {
        throw new AppError(
          HttpMessages.COMMERCIAL_DATA_MISSING,
          HttpStatus.CONFLICT,
        );
      }

      const subscription = await Subscription.findById(
        payment.subscriptionId,
      ).session(session);
      if (
        !subscription ||
        subscription.status === SubscriptionStatus.CANCELLED
      ) {
        throw new AppError(
          HttpMessages.PAYMENT_CONFIRMATION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      await SubscriptionService.evaluateAndPersistStatus(
        subscription,
        confirmedAt,
        session,
      );
      const current = await Subscription.findById(subscription._id).session(
        session,
      );
      if (!current) {
        throw new AppError(
          HttpMessages.PAYMENT_CONFIRMATION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      const confirmedCount = await Payment.countDocuments({
        subscriptionId: current._id,
        status: PaymentStatus.CONFIRMED,
      }).session(session);

      const isFirstPayment = confirmedCount === 0;
      const period = isFirstPayment
        ? BillingPeriodService.resolveFirstPaidPeriod({
            confirmedAt,
            trialEndsAt: current.trialEndsAt ?? null,
            timezone: current.timezone,
          })
        : BillingPeriodService.resolveRenewalPeriod({
            confirmedAt,
            currentPeriodEnd: current.currentPeriodEnd!,
            timezone: current.timezone,
            anchorDay:
              current.billingAnchorDay ??
              BillingPeriodService.civilDay(
                current.currentPeriodEnd!,
                current.timezone,
              ),
          });

      const overlapping = await Payment.findOne({
        subscriptionId: current._id,
        status: PaymentStatus.CONFIRMED,
        periodStart: { $lt: period.periodEnd },
        periodEnd: { $gt: period.periodStart },
      }).session(session);
      if (overlapping) {
        throw new AppError(
          HttpMessages.PAYMENT_CONFIRMATION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      let amount = current.agreedAmount ?? payment.amount;
      let priceKind = current.priceKind ?? PriceKind.STANDARD;
      let founder = current.founder;
      let assignedFounder = false;

      if (isFirstPayment) {
        const price = await PriceBookService.findActiveByCountry(
          company.country as CommercialCountry,
          session,
        );
        if (!price) {
          throw new AppError(
            HttpMessages.PRICE_BOOK_UNAVAILABLE,
            HttpStatus.CONFLICT,
          );
        }

        const previousPaid = await SubscriptionService.hadPreviousPaidContract(
          company._id.toString(),
        );
        if (!previousPaid) {
          assignedFounder = await FounderPricingService.tryAssign({
            companyId: company._id.toString(),
            subscriptionId: current._id.toString(),
            paymentId: payment._id.toString(),
            session,
          });
        }

        founder = assignedFounder;
        priceKind = assignedFounder ? PriceKind.FOUNDER : PriceKind.STANDARD;
        amount = assignedFounder ? price.founderAmount : price.standardAmount;
      }

      const nextStatus =
        current.status === SubscriptionStatus.TRIALING &&
        current.trialEndsAt &&
        confirmedAt.getTime() < current.trialEndsAt.getTime()
          ? SubscriptionStatus.TRIALING
          : SubscriptionStatus.ACTIVE;

      const updatedPayment = await Payment.findOneAndUpdate(
        { _id: payment._id, status: PaymentStatus.SUBMITTED },
        {
          status: PaymentStatus.CONFIRMED,
          confirmedAt,
          administratorId: new Types.ObjectId(input.administratorId),
          amount,
          periodStart: period.periodStart,
          periodEnd: period.periodEnd,
          note: input.note?.trim() || payment.note,
        },
        { session, returnDocument: "after" },
      );

      if (!updatedPayment) {
        throw new AppError(
          HttpMessages.PAYMENT_CONFIRMATION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      current.status = nextStatus;
      current.country = company.country;
      current.currency = payment.currency;
      current.agreedAmount = isFirstPayment ? amount : current.agreedAmount;
      current.priceKind = isFirstPayment ? priceKind : current.priceKind;
      current.founder = isFirstPayment ? founder : current.founder;
      current.billingAnchorDay = period.anchorDay;
      current.billingAnchorAt = period.anchorAt;
      current.currentPeriodStart = period.periodStart;
      current.currentPeriodEnd = period.periodEnd;
      current.graceEndsAt = period.graceEndsAt;
      await current.save({ session });

      return updatedPayment;
    });

    await this.safeAudit({
      actorId: input.administratorId,
      actorKind: "platform_administrator",
      companyId: result.companyId.toString(),
      operation: "PLATFORM_PAYMENT_CONFIRMED",
      after: {
        paymentId: result._id.toString(),
        amount: result.amount,
        periodStart: result.periodStart,
        periodEnd: result.periodEnd,
      },
    });

    if (result.status === PaymentStatus.CONFIRMED) {
      await this.safeNotify(() =>
        CommercialNotificationService.notifyPaymentConfirmed({
          companyId: result.companyId.toString(),
          paymentId: result._id.toString(),
        }),
      );
    }

    return this.toResponse(result);
  }

  public async reject(input: {
    paymentId: string;
    administratorId: string;
    reason?: string;
  }) {
    if (!Types.ObjectId.isValid(input.paymentId)) {
      throw new AppError(HttpMessages.PAYMENT_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const updated = await Payment.findOneAndUpdate(
      { _id: input.paymentId, status: PaymentStatus.SUBMITTED },
      {
        status: PaymentStatus.REJECTED,
        rejectedAt: new Date(),
        administratorId: new Types.ObjectId(input.administratorId),
        note: input.reason?.trim() || null,
      },
      { returnDocument: "after" },
    );

    if (!updated) {
      const existing = await Payment.findById(input.paymentId);
      if (!existing) {
        throw new AppError(HttpMessages.PAYMENT_NOT_FOUND, HttpStatus.NOT_FOUND);
      }
      if (existing.status === PaymentStatus.REJECTED) {
        return this.toResponse(existing);
      }
      throw new AppError(
        HttpMessages.PAYMENT_REJECTION_REFUSED,
        HttpStatus.CONFLICT,
      );
    }

    await this.safeAudit({
      actorId: input.administratorId,
      actorKind: "platform_administrator",
      companyId: updated.companyId.toString(),
      operation: "PLATFORM_PAYMENT_REJECTED",
      reason: input.reason ?? null,
      after: { paymentId: updated._id.toString(), status: updated.status },
    });

    await this.safeNotify(() =>
      CommercialNotificationService.notifyPaymentRejected({
        companyId: updated.companyId.toString(),
        paymentId: updated._id.toString(),
      }),
    );

    return this.toResponse(updated);
  }

  private async submit(input: {
    companyId: string;
    submittedBy: string;
    actorKind: "tenant_user" | "platform_administrator";
    method: string;
    reference?: string;
    idempotencyKey: string;
    currency?: string;
    amount?: number;
  }) {
    const idempotencyKey = input.idempotencyKey.trim();
    if (!idempotencyKey) {
      throw new AppError(HttpMessages.PAYMENT_INVALID, HttpStatus.BAD_REQUEST);
    }

    const company = await this.requireCommercialCompany(input.companyId);
    const currency = currencyForCountry(company.country);
    if (!currency) {
      throw new AppError(
        HttpMessages.COMMERCIAL_DATA_MISSING,
        HttpStatus.CONFLICT,
      );
    }
    if (input.currency && input.currency !== currency) {
      throw new AppError(HttpMessages.CURRENCY_MISMATCH, HttpStatus.BAD_REQUEST);
    }
    if (!isPaymentMethodAllowed(company.country, input.method)) {
      throw new AppError(
        HttpMessages.PAYMENT_METHOD_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    const subscription = await SubscriptionService.evaluateCurrentByCompanyId(
      input.companyId,
    );
    if (!subscription || subscription.status === SubscriptionStatus.CANCELLED) {
      throw new AppError(
        HttpMessages.COMMERCIAL_DATA_MISSING,
        HttpStatus.CONFLICT,
      );
    }

    const fingerprint = this.fingerprint({
      companyId: input.companyId,
      method: input.method,
      reference: input.reference ?? "",
      subscriptionId: subscription._id.toString(),
    });

    const existing = await Payment.findOne({ idempotencyKey });
    if (existing) {
      if (existing.requestFingerprint !== fingerprint) {
        throw new AppError(
          HttpMessages.PAYMENT_IDEMPOTENCY_CONFLICT,
          HttpStatus.CONFLICT,
        );
      }
      return this.toResponse(existing);
    }

    const pending = await Payment.findOne({
      subscriptionId: subscription._id,
      status: PaymentStatus.SUBMITTED,
    });
    if (pending) {
      throw new AppError(
        HttpMessages.PAYMENT_PENDING_EXISTS,
        HttpStatus.CONFLICT,
      );
    }

    const amount = await this.resolveQuotedAmount(
      company.country as CommercialCountry,
      subscription,
    );

    try {
      const created = await Payment.create({
        companyId: company._id,
        subscriptionId: subscription._id,
        amount,
        currency,
        method: input.method,
        reference: input.reference?.trim() || null,
        status: PaymentStatus.SUBMITTED,
        submittedAt: new Date(),
        submittedBy: new Types.ObjectId(input.submittedBy),
        idempotencyKey,
        requestFingerprint: fingerprint,
      });

      await this.safeAudit({
        actorId: input.submittedBy,
        actorKind: input.actorKind,
        companyId: input.companyId,
        operation: "PAYMENT_SUBMITTED",
        after: {
          paymentId: created._id.toString(),
          amount: created.amount,
          currency: created.currency,
          method: created.method,
        },
      });

      await this.safeNotify(() =>
        CommercialNotificationService.notifyPaymentSubmitted({
          companyId: input.companyId,
          paymentId: created._id.toString(),
        }),
      );

      return this.toResponse(created);
    } catch (error) {
      if (this.isDuplicateKey(error)) {
        const raced = await Payment.findOne({ idempotencyKey });
        if (raced && raced.requestFingerprint === fingerprint) {
          return this.toResponse(raced);
        }
        throw new AppError(
          HttpMessages.PAYMENT_PENDING_EXISTS,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  private async resolveQuotedAmount(
    country: CommercialCountry,
    subscription: {
      agreedAmount?: number | null;
    },
  ): Promise<number> {
    if (subscription.agreedAmount != null) {
      return subscription.agreedAmount;
    }

    const price = await PriceBookService.findActiveByCountry(country);
    if (!price) {
      throw new AppError(
        HttpMessages.PRICE_BOOK_UNAVAILABLE,
        HttpStatus.CONFLICT,
      );
    }

    const counter = await FounderPricingService.getOrCreate();
    return counter.usedSlots < counter.maxSlots
      ? price.founderAmount
      : price.standardAmount;
  }

  private async listPaymentsForCompany(companyId: string) {
    const payments = await Payment.find({ companyId }).sort({ submittedAt: -1 });
    return payments.map((payment) => this.toResponse(payment));
  }

  private async requireCommercialCompany(companyId: string) {
    if (!Types.ObjectId.isValid(companyId)) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    const company = await Company.findOne({ _id: companyId, deletedAt: null });
    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (!company.country || !company.approvalStatus) {
      throw new AppError(
        HttpMessages.COMMERCIAL_DATA_MISSING,
        HttpStatus.CONFLICT,
      );
    }
    return company;
  }

  private assertSameTenant(companyId: string, tenantCompanyId: string) {
    if (companyId !== tenantCompanyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
  }

  private fingerprint(input: {
    companyId: string;
    method: string;
    reference: string;
    subscriptionId: string;
  }): string {
    return createHash("sha256")
      .update(
        [
          input.companyId,
          input.subscriptionId,
          input.method,
          input.reference.trim(),
        ].join("|"),
      )
      .digest("hex");
  }

  private toResponse(payment: PaymentDocument) {
    return {
      id: payment._id.toString(),
      companyId: payment.companyId.toString(),
      subscriptionId: payment.subscriptionId.toString(),
      amount: payment.amount,
      currency: payment.currency,
      method: payment.method,
      reference: payment.reference ?? null,
      status: payment.status,
      submittedAt: payment.submittedAt,
      confirmedAt: payment.confirmedAt ?? null,
      rejectedAt: payment.rejectedAt ?? null,
      administratorId: payment.administratorId?.toString() ?? null,
      periodStart: payment.periodStart ?? null,
      periodEnd: payment.periodEnd ?? null,
      note: payment.note ?? null,
    };
  }

  private async safeAudit(
    input: Parameters<typeof PlatformAuditService.record>[0],
  ) {
    try {
      await PlatformAuditService.record(input);
    } catch (error) {
      Logger.error("Falha ao auditar operação comercial.", {
        error: error instanceof Error ? error.message : String(error),
        operation: input.operation,
      });
    }
  }

  private async safeNotify(operation: () => Promise<void>) {
    try {
      await operation();
    } catch (error) {
      Logger.error("Falha ao notificar operação comercial.", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private isDuplicateKey(error: unknown): boolean {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    );
  }
}

export default new PaymentService();
