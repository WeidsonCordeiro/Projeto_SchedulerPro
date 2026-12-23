export const PlatformAdministratorStatus = {
  PENDING_MFA: "pending_mfa",
  ACTIVE: "active",
  DISABLED: "disabled",
} as const;

export type PlatformAdministratorStatus =
  (typeof PlatformAdministratorStatus)[keyof typeof PlatformAdministratorStatus];

export const PlatformActivationPurpose = {
  PLATFORM_MFA_ACTIVATION: "PLATFORM_MFA_ACTIVATION",
} as const;

export const PlatformPermission = {
  PLATFORM_COMPANY_READ: "PLATFORM_COMPANY_READ",
  PLATFORM_PAYMENT_RECORD: "PLATFORM_PAYMENT_RECORD",
  PLATFORM_COMPANY_SUSPEND: "PLATFORM_COMPANY_SUSPEND",
  PLATFORM_COMPANY_REACTIVATE: "PLATFORM_COMPANY_REACTIVATE",
  PLATFORM_TRIAL_EXTEND: "PLATFORM_TRIAL_EXTEND",
  PLATFORM_PRICE_UPDATE: "PLATFORM_PRICE_UPDATE",
  PLATFORM_OPERATION_REQUEST_REVIEW: "PLATFORM_OPERATION_REQUEST_REVIEW",
  PLATFORM_REGISTRATION_REVIEW: "PLATFORM_REGISTRATION_REVIEW",
  PLATFORM_REENTRY_REVIEW: "PLATFORM_REENTRY_REVIEW",
  PLATFORM_FINANCIAL_EXCEPTION: "PLATFORM_FINANCIAL_EXCEPTION",
  PLATFORM_METRICS_READ: "PLATFORM_METRICS_READ",
  PLATFORM_SETTINGS: "PLATFORM_SETTINGS",
} as const;

export type PlatformPermission =
  (typeof PlatformPermission)[keyof typeof PlatformPermission];

export const ALL_PLATFORM_PERMISSIONS: PlatformPermission[] =
  Object.values(PlatformPermission);

export const CompanyApprovalStatus = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  NOT_REQUIRED: "not_required",
} as const;

export type CompanyApprovalStatus =
  (typeof CompanyApprovalStatus)[keyof typeof CompanyApprovalStatus];

export const SubscriptionStatus = {
  TRIALING: "trialing",
  ACTIVE: "active",
  PAST_DUE: "past_due",
  CANCELLED: "cancelled",
} as const;

export type SubscriptionStatus =
  (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

export const CURRENT_SUBSCRIPTION_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.TRIALING,
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.PAST_DUE,
];

export const OperationRequestType = {
  DEACTIVATE: "deactivate",
  REACTIVATE: "reactivate",
} as const;

export type OperationRequestType =
  (typeof OperationRequestType)[keyof typeof OperationRequestType];

export const OperationRequestStatus = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const;

export const PlatformAuditActorKind = {
  PLATFORM_ADMINISTRATOR: "platform_administrator",
  TENANT_USER: "tenant_user",
} as const;

export type PlatformAuditActorKind =
  (typeof PlatformAuditActorKind)[keyof typeof PlatformAuditActorKind];

export type OperationRequestStatus =
  (typeof OperationRequestStatus)[keyof typeof OperationRequestStatus];

export const PLATFORM_ACTIVATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
