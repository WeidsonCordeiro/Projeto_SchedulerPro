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
  PLATFORM_PRICE_READ: "PLATFORM_PRICE_READ",
  PLATFORM_PAYMENT_READ: "PLATFORM_PAYMENT_READ",
  PLATFORM_SUBSCRIPTION_READ: "PLATFORM_SUBSCRIPTION_READ",
  PLATFORM_FOUNDER_READ: "PLATFORM_FOUNDER_READ",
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

export const PaymentStatus = {
  SUBMITTED: "submitted",
  CONFIRMED: "confirmed",
  REJECTED: "rejected",
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const PaymentMethod = {
  PIX: "pix",
  MBWAY: "mbway",
  BANK_TRANSFER: "bank_transfer",
} as const;

export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PriceKind = {
  FOUNDER: "founder",
  STANDARD: "standard",
} as const;

export type PriceKind = (typeof PriceKind)[keyof typeof PriceKind];

export const CommercialCurrency = {
  EUR: "EUR",
  BRL: "BRL",
} as const;

export type CommercialCurrency =
  (typeof CommercialCurrency)[keyof typeof CommercialCurrency];

export const CommercialCountry = {
  PT: "PT",
  BR: "BR",
} as const;

export type CommercialCountry =
  (typeof CommercialCountry)[keyof typeof CommercialCountry];

export const PLAN_CODE_BARBEARIA = "barbearia";
export const FOUNDER_MAX_SLOTS = 5;
export const GRACE_CALENDAR_DAYS = 3;
export const FINANCIAL_EXCEPTION_MAX_DAYS = 7;
export const INITIAL_FOUNDER_AMOUNT = 49.99;
export const INITIAL_STANDARD_AMOUNT = 79.99;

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
