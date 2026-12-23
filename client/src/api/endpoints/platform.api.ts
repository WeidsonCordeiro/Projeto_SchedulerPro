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
};

export default platformApi;
