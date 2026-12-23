import CompanyRepository from "../../companies/repositories/CompanyRepository";
import SubscriptionService from "./SubscriptionService";
import { Role } from "../../../constants/roles";
import { CompanyApprovalStatus } from "../../../constants/platform";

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

    const company = await CompanyRepository.findById(input.companyId);

    if (!company) {
      reasons.push("COMPANY_NOT_FOUND");
      return this.decide(input, reasons, evaluatedAt, false);
    }

    const subscription = await SubscriptionService.findCurrentByCompanyId(
      input.companyId,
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

    if (input.adminSuspensionActive) {
      reasons.push("ADMIN_SUSPENSION");
    }

    if (company.isActive === false) {
      reasons.push("OPERATIONAL_DEACTIVATION");
    }

    if (subscription?.status === "cancelled") {
      reasons.push("SUBSCRIPTION_CANCELLED");
    }

    if (
      subscription?.status === "trialing" &&
      subscription.trialEndsAt &&
      subscription.trialEndsAt.getTime() <= evaluatedAt.getTime()
    ) {
      reasons.push("TRIAL_EXPIRED");
    }

    if (input.financialSuspensionActive && !input.financialExceptionValid) {
      reasons.push("FINANCIAL_SUSPENSION");
    }

    if (
      subscription &&
      hasCommercialData(company) &&
      subscription.status !== "trialing" &&
      subscription.status !== "active" &&
      subscription.status !== "past_due" &&
      subscription.status !== "cancelled"
    ) {
      reasons.push("NO_ACTIVE_ENTITLEMENT");
    }

    const ownerLimitedAccess =
      input.user?.role === Role.OWNER &&
      reasons.some((reason) => reason !== "EMAIL_NOT_VERIFIED");

    return this.decide(input, reasons, evaluatedAt, ownerLimitedAccess);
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
