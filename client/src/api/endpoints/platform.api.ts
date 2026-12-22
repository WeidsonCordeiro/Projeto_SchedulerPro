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
};

export default platformApi;
