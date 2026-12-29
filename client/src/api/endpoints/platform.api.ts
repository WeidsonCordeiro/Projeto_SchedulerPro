import { platformClient } from "../platformClient";
import type { ApiResponse } from "../../types/api";

export interface PlatformAdministratorSession {
  id: string;
  email: string;
  status: string;
  permissions: string[];
}

export interface PlatformActivationSetup {
  email: string;
  secret: string;
  otpauthUrl: string;
}

export interface PlatformSettings {
  requireCompanyApproval: boolean;
}

export interface PlatformOperationRequest {
  id: string;
  companyId: string;
  type: "deactivate" | "reactivate";
  status: "pending" | "approved" | "rejected";
  requestedBy: string;
  reason: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  createdAt: string;
  updatedAt: string;
  company: {
    id: string;
    name: string;
    isActive: boolean;
    country: string | null;
    approvalStatus: string | null;
  } | null;
  owner: { name: string; email: string } | null;
  subscriptionStatus: string | null;
}

export interface PlatformPriceBook {
  id: string;
  planCode?: string;
  country: string;
  currency: string;
  founderAmount: number;
  standardAmount: number;
  active: boolean;
  validFrom: string;
  validTo?: string | null;
  reason?: string | null;
}

export interface PlatformPayment {
  id: string;
  companyId: string;
  subscriptionId: string;
  amount: number;
  currency: string;
  method: string;
  reference: string | null;
  status: "submitted" | "confirmed" | "rejected";
  submittedAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  note: string | null;
}

export interface PlatformSubscription {
  id: string;
  companyId: string;
  companyName: string | null;
  country: string | null;
  status: string;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  agreedAmount: number | null;
  currency: string | null;
  priceKind: string | null;
  founder: boolean;
  cancellationRequestedAt?: string | null;
  cancelEffectiveAt?: string | null;
}

export interface PlatformReentryRequest {
  id: string;
  companyId: string;
  companyName: string | null;
  country: string | null;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export interface PlatformFounderCounter {
  usedSlots: number;
  maxSlots: number;
  remainingSlots: number;
}

export interface PlatformRegistration {
  id: string;
  name: string;
  country: string | null;
  timezone: string;
  isActive: boolean;
  approvalRequired: boolean | null;
  approvalStatus: string | null;
  owner: {
    name: string;
    email: string;
    emailVerified: boolean;
  } | null;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  trialExtensionDays: number;
}

const platformApi = {
  async beginActivation(token: string) {
    const { data } = await platformClient.post<ApiResponse<PlatformActivationSetup>>(
      "/platform/activate",
      { token },
    );
    return data;
  },

  async confirmActivation(token: string, totpCode: string) {
    const { data } = await platformClient.post<ApiResponse<{ status: string }>>(
      "/platform/activate/confirm",
      { token, totpCode },
    );
    return data;
  },

  async login(payload: { email: string; password: string; totpCode: string }) {
    const { data } = await platformClient.post<
      ApiResponse<PlatformAdministratorSession>
    >("/platform/auth/login", payload);
    return data;
  },

  async me() {
    const { data } = await platformClient.get<
      ApiResponse<PlatformAdministratorSession>
    >("/platform/auth/me");
    return data;
  },

  async logout() {
    const { data } = await platformClient.post<ApiResponse<null>>(
      "/platform/auth/logout",
    );
    return data;
  },

  async settings() {
    const { data } = await platformClient.get<ApiResponse<PlatformSettings>>(
      "/platform/settings",
    );
    return data;
  },

  async updateSettings(payload: PlatformSettings) {
    const { data } = await platformClient.patch<ApiResponse<PlatformSettings>>(
      "/platform/settings",
      payload,
    );
    return data;
  },

  async listRegistrations(status?: string) {
    const { data } = await platformClient.get<
      ApiResponse<PlatformRegistration[]>
    >("/platform/registrations", {
      params: status ? { status } : undefined,
    });
    return data;
  },

  async approveRegistration(companyId: string) {
    const { data } = await platformClient.post(
      `/platform/registrations/${companyId}/approve`,
    );
    return data;
  },

  async rejectRegistration(companyId: string) {
    const { data } = await platformClient.post(
      `/platform/registrations/${companyId}/reject`,
    );
    return data;
  },

  async reconsiderRegistration(companyId: string) {
    const { data } = await platformClient.post(
      `/platform/registrations/${companyId}/reconsider`,
    );
    return data;
  },

  async listOperationRequests(status?: string) {
    const { data } = await platformClient.get<
      ApiResponse<PlatformOperationRequest[]>
    >("/platform/operation-requests", {
      params: status ? { status } : undefined,
    });
    return data;
  },

  async approveOperationRequest(requestId: string, reason?: string) {
    const { data } = await platformClient.post(
      `/platform/operation-requests/${requestId}/approve`,
      reason ? { reason } : {},
    );
    return data;
  },

  async rejectOperationRequest(requestId: string, reason?: string) {
    const { data } = await platformClient.post(
      `/platform/operation-requests/${requestId}/reject`,
      reason ? { reason } : {},
    );
    return data;
  },

  async extendTrial(
    companyId: string,
    payload: { days: number; reason: string },
  ) {
    const { data } = await platformClient.post(
      `/platform/registrations/${companyId}/extend-trial`,
      payload,
    );
    return data;
  },

  async listPriceBook() {
    const { data } = await platformClient.get<ApiResponse<PlatformPriceBook[]>>(
      "/platform/price-book",
    );
    return data;
  },

  async listPriceBookHistory() {
    const { data } = await platformClient.get<ApiResponse<PlatformPriceBook[]>>(
      "/platform/price-book/history",
    );
    return data;
  },

  async updatePriceBook(payload: {
    country: string;
    founderAmount: number;
    standardAmount: number;
    reason: string;
  }) {
    const { data } = await platformClient.patch<ApiResponse<PlatformPriceBook>>(
      "/platform/price-book",
      payload,
    );
    return data;
  },

  async listSubscriptions() {
    const { data } = await platformClient.get<
      ApiResponse<PlatformSubscription[]>
    >("/platform/subscriptions");
    return data;
  },

  async listPayments(status?: string) {
    const { data } = await platformClient.get<ApiResponse<PlatformPayment[]>>(
      "/platform/payments",
      { params: status ? { status } : undefined },
    );
    return data;
  },

  async registerPayment(payload: {
    companyId: string;
    method: string;
    reference?: string;
    idempotencyKey: string;
    note?: string;
  }) {
    const { data } = await platformClient.post("/platform/payments", payload);
    return data;
  },

  async confirmPayment(paymentId: string, note?: string) {
    const { data } = await platformClient.post(
      `/platform/payments/${paymentId}/confirm`,
      note ? { note } : {},
    );
    return data;
  },

  async rejectPayment(paymentId: string, reason?: string) {
    const { data } = await platformClient.post(
      `/platform/payments/${paymentId}/reject`,
      reason ? { reason } : {},
    );
    return data;
  },

  async getCompanyAccess(companyId: string) {
    const { data } = await platformClient.get(
      `/platform/companies/${companyId}/access`,
    );
    return data;
  },

  async listAdminSuspensions(companyId: string) {
    const { data } = await platformClient.get(
      `/platform/companies/${companyId}/admin-suspensions`,
    );
    return data;
  },

  async suspendCompany(companyId: string, reason: string) {
    const { data } = await platformClient.post(
      `/platform/companies/${companyId}/admin-suspensions`,
      { reason },
    );
    return data;
  },

  async liftCompanySuspension(companyId: string, reason: string) {
    const { data } = await platformClient.post(
      `/platform/companies/${companyId}/admin-suspensions/lift`,
      { reason },
    );
    return data;
  },

  async listFinancialExceptions(companyId: string) {
    const { data } = await platformClient.get(
      `/platform/companies/${companyId}/financial-exceptions`,
    );
    return data;
  },

  async grantFinancialException(
    companyId: string,
    payload: { reason: string; days: number },
  ) {
    const { data } = await platformClient.post(
      `/platform/companies/${companyId}/financial-exceptions`,
      payload,
    );
    return data;
  },

  async listReentries() {
    const { data } = await platformClient.get<
      ApiResponse<PlatformReentryRequest[]>
    >("/platform/reentries");
    return data;
  },

  async approveReentry(requestId: string) {
    const { data } = await platformClient.post(
      `/platform/reentries/${requestId}/approve`,
    );
    return data;
  },

  async rejectReentry(requestId: string, reason: string) {
    const { data } = await platformClient.post(
      `/platform/reentries/${requestId}/reject`,
      { reason },
    );
    return data;
  },

  async getFounderCounter() {
    const { data } = await platformClient.get<
      ApiResponse<PlatformFounderCounter>
    >("/platform/founder-counter");
    return data;
  },
};

export default platformApi;
