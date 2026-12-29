import { ClientSession } from "mongoose";
import CompanyRepository from "../../companies/repositories/CompanyRepository";
import SubscriptionService from "./SubscriptionService";
import AdminSuspensionService from "./AdminSuspensionService";
import FinancialExceptionService from "./FinancialExceptionService";
import BillingPeriodService from "./BillingPeriodService";
import { Role } from "../../../constants/roles";
import {
  CompanyApprovalStatus,
  SubscriptionStatus,
} from "../../../constants/platform";

export type CompanyAccessOperation =
  | "AUTHENTICATE"
  | "OWNER_ADMIN_READ"
  | "TENANT_OPERATE"
  | "PUBLIC_BOOK"
  | "PUBLIC_RESCHEDULE"
  | "PUBLIC_CANCEL_EXISTING"
  | "CLIENT_INVITE_ACCEPT"
  | "REMINDER_SEND"
  | "APPOINTMENT_EXPIRE";

export type CompanyAccessDenialReason =
  | "COMPANY_NOT_FOUND"
  | "LEGACY_COMMERCIAL_DATA_MISSING"
  | "REGISTRATION_PENDING"
  | "REGISTRATION_REJECTED"
  | "EMAIL_NOT_VERIFIED"
  | "USER_INACTIVE"
  | "USER_SUSPENDED_BY_COMPANY"
  | "ADMIN_SUSPENSION"
  | "OPERATIONAL_DEACTIVATION"
  | "SUBSCRIPTION_CANCELLED"
  | "TRIAL_EXPIRED"
  | "FINANCIAL_SUSPENSION"
  | "NO_ACTIVE_ENTITLEMENT";

export interface CompanyAccessDecision {
  allowed: boolean;
  operation: CompanyAccessOperation;
  reason: CompanyAccessDenialReason | null;
  reasons: CompanyAccessDenialReason[];
  companyId: string;
  evaluatedAt: Date;
  ownerLimitedAccess: boolean;
}

export interface CompanyAccessUserSnapshot {
  role?: Role;
  emailVerified?: boolean;
  isActive?: boolean;
  companyDeactivationSuspended?: boolean;
}

export interface CompanyAccessEvaluationInput {
  companyId: string;
  operation: CompanyAccessOperation;
  user?: CompanyAccessUserSnapshot;
  adminSuspensionActive?: boolean;
  financialSuspensionActive?: boolean;
  financialExceptionValid?: boolean;
  evaluatedAt?: Date;
  session?: ClientSession;
}

const REASON_PRIORITY: CompanyAccessDenialReason[] = [
  "COMPANY_NOT_FOUND",
  "LEGACY_COMMERCIAL_DATA_MISSING",
  "REGISTRATION_REJECTED",
  "REGISTRATION_PENDING",
  "EMAIL_NOT_VERIFIED",
  "USER_INACTIVE",
  "USER_SUSPENDED_BY_COMPANY",
  "ADMIN_SUSPENSION",
  "OPERATIONAL_DEACTIVATION",
  "SUBSCRIPTION_CANCELLED",
  "TRIAL_EXPIRED",
  "FINANCIAL_SUSPENSION",
  "NO_ACTIVE_ENTITLEMENT",
];

function pickPrimaryReason(
  reasons: CompanyAccessDenialReason[],
): CompanyAccessDenialReason | null {
  for (const reason of REASON_PRIORITY) {
    if (reasons.includes(reason)) {
      return reason;
    }
  }
  return reasons[0] ?? null;
}

function hasCommercialData(company: {
  country?: string | null;
  approvalStatus?: string | null;
}): boolean {
  return Boolean(company.country && company.approvalStatus);
}

class CompanyAccessPolicy {
  public async evaluate(
    input: CompanyAccessEvaluationInput,
  ): Promise<CompanyAccessDecision> {
    const evaluatedAt = input.evaluatedAt ?? new Date();
    const reasons: CompanyAccessDenialReason[] = [];

    const company = await CompanyRepository.findById(input.companyId, {
      session: input.session,
    });

    if (!company) {
      reasons.push("COMPANY_NOT_FOUND");
      return this.decide(input, reasons, evaluatedAt, false);
    }

    const subscription = await SubscriptionService.findForAccess(
      input.companyId,
      input.session,
    );

    if (!hasCommercialData(company) || !subscription) {
      reasons.push("LEGACY_COMMERCIAL_DATA_MISSING");
    } else {
      if (company.approvalStatus === CompanyApprovalStatus.REJECTED) {
        reasons.push("REGISTRATION_REJECTED");
      }
      if (company.approvalStatus === CompanyApprovalStatus.PENDING) {
        reasons.push("REGISTRATION_PENDING");
      }
    }

    if (input.user?.emailVerified === false) {
      reasons.push("EMAIL_NOT_VERIFIED");
    }

    if (input.user?.isActive === false) {
      reasons.push("USER_INACTIVE");
    }

    if (input.user?.companyDeactivationSuspended) {
      reasons.push("USER_SUSPENDED_BY_COMPANY");
    }

    if (company.isActive === false) {
      reasons.push("OPERATIONAL_DEACTIVATION");
    }

    const adminSuspensionActive =
      input.adminSuspensionActive ??
      Boolean(
        await AdminSuspensionService.findActive(
          input.companyId,
          evaluatedAt,
          input.session,
        ),
      );
    if (adminSuspensionActive && !reasons.includes("ADMIN_SUSPENSION")) {
      reasons.push("ADMIN_SUSPENSION");
    }

    const cancellationEffective = Boolean(
      subscription &&
        (subscription.status === SubscriptionStatus.CANCELLED ||
          (subscription.cancelEffectiveAt &&
            subscription.cancelEffectiveAt.getTime() <= evaluatedAt.getTime())),
    );
    if (cancellationEffective) {
      reasons.push("SUBSCRIPTION_CANCELLED");
    }

    if (subscription && hasCommercialData(company) && !cancellationEffective) {
      const commercial = this.commercialBlock(subscription, evaluatedAt);
      if (commercial === "NO_ACTIVE_ENTITLEMENT") {
        reasons.push("NO_ACTIVE_ENTITLEMENT");
      }
      if (
        commercial === "TRIAL_EXPIRED" ||
        commercial === "FINANCIAL_SUSPENSION"
      ) {
        const exceptionValid =
          input.financialExceptionValid ??
          Boolean(
            await FinancialExceptionService.findValid(
              input.companyId,
              evaluatedAt,
              input.session,
            ),
          );
        const financiallySuspended =
          input.financialSuspensionActive ?? true;
        if (financiallySuspended && !exceptionValid) {
          reasons.push(commercial);
        }
      } else if (
        input.financialSuspensionActive &&
        !input.financialExceptionValid
      ) {
        reasons.push("FINANCIAL_SUSPENSION");
      }
    } else if (
      input.financialSuspensionActive &&
      !input.financialExceptionValid
    ) {
      reasons.push("FINANCIAL_SUSPENSION");
    }

    const ownerLimitedAccess =
      input.user?.role === Role.OWNER &&
      reasons.some((reason) => reason !== "EMAIL_NOT_VERIFIED");

    return this.decide(input, reasons, evaluatedAt, ownerLimitedAccess);
  }

  private commercialBlock(
    subscription: {
      status: string;
      timezone: string;
      trialEndsAt?: Date | null;
      currentPeriodStart?: Date | null;
      currentPeriodEnd?: Date | null;
      graceEndsAt?: Date | null;
    },
    now: Date,
  ): "TRIAL_EXPIRED" | "FINANCIAL_SUSPENSION" | "NO_ACTIVE_ENTITLEMENT" | null {
    const trialOpen =
      Boolean(subscription.trialEndsAt) &&
      now.getTime() < subscription.trialEndsAt!.getTime();
    if (
      subscription.status === SubscriptionStatus.TRIALING &&
      trialOpen
    ) {
      return null;
    }

    const periodOpen =
      Boolean(subscription.currentPeriodStart) &&
      Boolean(subscription.currentPeriodEnd) &&
      subscription.currentPeriodStart!.getTime() <= now.getTime() &&
      subscription.currentPeriodEnd!.getTime() > now.getTime();
    if (periodOpen) {
      return null;
    }

    const dueAt =
      subscription.currentPeriodEnd ?? subscription.trialEndsAt ?? null;
    if (!dueAt) {
      return subscription.status === SubscriptionStatus.TRIALING
        ? "TRIAL_EXPIRED"
        : "NO_ACTIVE_ENTITLEMENT";
    }

    const graceEndsAt =
      subscription.graceEndsAt ??
      BillingPeriodService.graceEndsAt(dueAt, subscription.timezone);
    if (now.getTime() < graceEndsAt.getTime()) {
      return null;
    }

    if (!subscription.currentPeriodEnd) {
      return "TRIAL_EXPIRED";
    }

    return "FINANCIAL_SUSPENSION";
  }

  private decide(
    input: CompanyAccessEvaluationInput,
    reasons: CompanyAccessDenialReason[],
    evaluatedAt: Date,
    ownerLimitedAccess: boolean,
  ): CompanyAccessDecision {
    const uniqueReasons = [...new Set(reasons)];
    const primary = pickPrimaryReason(uniqueReasons);

    if (input.operation === "PUBLIC_CANCEL_EXISTING") {
      const blocked = uniqueReasons.includes("COMPANY_NOT_FOUND");
      return {
        allowed: !blocked,
        operation: input.operation,
        reason: blocked ? "COMPANY_NOT_FOUND" : null,
        reasons: uniqueReasons,
        companyId: input.companyId,
        evaluatedAt,
        ownerLimitedAccess,
      };
    }

    if (
      input.operation === "AUTHENTICATE" ||
      input.operation === "OWNER_ADMIN_READ"
    ) {
      const authBlocking = uniqueReasons.filter((reason) =>
        [
          "COMPANY_NOT_FOUND",
          "EMAIL_NOT_VERIFIED",
          "USER_INACTIVE",
          "USER_SUSPENDED_BY_COMPANY",
        ].includes(reason),
      );

      if (input.user?.role === Role.OWNER || input.operation === "OWNER_ADMIN_READ") {
        const ownerBlocking = uniqueReasons.filter((reason) =>
          ["COMPANY_NOT_FOUND", "EMAIL_NOT_VERIFIED"].includes(reason),
        );
        return {
          allowed: ownerBlocking.length === 0,
          operation: input.operation,
          reason: pickPrimaryReason(ownerBlocking),
          reasons: uniqueReasons,
          companyId: input.companyId,
          evaluatedAt,
          ownerLimitedAccess: true,
        };
      }

      return {
        allowed: authBlocking.length === 0 && uniqueReasons.length === 0,
        operation: input.operation,
        reason: pickPrimaryReason(
          authBlocking.length > 0 ? authBlocking : uniqueReasons,
        ),
        reasons: uniqueReasons,
        companyId: input.companyId,
        evaluatedAt,
        ownerLimitedAccess,
      };
    }

    if (input.operation === "APPOINTMENT_EXPIRE") {
      return {
        allowed: !uniqueReasons.includes("COMPANY_NOT_FOUND"),
        operation: input.operation,
        reason: uniqueReasons.includes("COMPANY_NOT_FOUND")
          ? "COMPANY_NOT_FOUND"
          : null,
        reasons: uniqueReasons,
        companyId: input.companyId,
        evaluatedAt,
        ownerLimitedAccess,
      };
    }

    return {
      allowed: uniqueReasons.length === 0,
      operation: input.operation,
      reason: primary,
      reasons: uniqueReasons,
      companyId: input.companyId,
      evaluatedAt,
      ownerLimitedAccess,
    };
  }
}

export default new CompanyAccessPolicy();
