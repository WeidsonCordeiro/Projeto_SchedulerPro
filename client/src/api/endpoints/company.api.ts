import { apiClient } from "../apiClient";
import type { ApiResponse } from "../../types/api";
import type {
  Company,
  CompanyAccessStatus,
  CompanyBilling,
  CompanyPayment,
  OperationRequest,
  ReentryRequest,
  UpdateCompanyPayload,
} from "../../types/company";

export const companyApi = {
  /**
   * GET /companies.
   *
   * O backend filtra a lista pelo companyId do usuário autenticado
   * (CompanyService.findAll usa req.user.companyId), portanto o resultado
   * contém apenas a empresa da sessão. Não há endpoint /companies/me;
   * este é o equivalente autenticado para leitura e o frontend NÃO envia
   * companyId.
   */
  async getCompany(): Promise<ApiResponse<Company[]>> {
    const { data } = await apiClient.get<ApiResponse<Company[]>>("/companies");
    return data;
  },

  /**
   * PATCH /companies/:id.
   *
   * O id é o companyId da sessão (AuthUser.companyId), nunca um valor
   * escolhido pelo usuário.
   */
  async updateCompany(id: string, payload: UpdateCompanyPayload) {
    const { data } = await apiClient.patch<ApiResponse<Company>>(
      `/companies/${id}`,
      payload,
    );
    return data;
  },

  /**
   * POST /companies/:id/logo (multipart/form-data, campo "logo").
   * Envia/substitui a logo da empresa. O axios gera o boundary do multipart.
   */
  async uploadCompanyLogo(id: string, file: File) {
    const formData = new FormData();
    formData.append("logo", file);
    const { data } = await apiClient.post<ApiResponse<Company>>(
      `/companies/${id}/logo`,
      formData,
    );
    return data;
  },

  /** DELETE /companies/:id/logo. Remove a logo (idempotente no backend). */
  async removeCompanyLogo(id: string) {
    const { data } = await apiClient.delete<ApiResponse<Company>>(
      `/companies/${id}/logo`,
    );
    return data;
  },

  async getAccess(id: string) {
    const { data } = await apiClient.get<ApiResponse<CompanyAccessStatus>>(
      `/companies/${id}/access`,
    );
    return data;
  },

  async getBilling(id: string) {
    const { data } = await apiClient.get<ApiResponse<CompanyBilling>>(
      `/companies/${id}/billing`,
    );
    return data;
  },

  async listPayments(id: string) {
    const { data } = await apiClient.get<ApiResponse<CompanyPayment[]>>(
      `/companies/${id}/payments`,
    );
    return data;
  },

  async cancelSubscription(id: string) {
    const { data } = await apiClient.post(`/companies/${id}/subscription/cancel`);
    return data;
  },

  async listReentry(id: string) {
    const { data } = await apiClient.get<ApiResponse<ReentryRequest[]>>(
      `/companies/${id}/reentry`,
    );
    return data;
  },

  async requestReentry(id: string) {
    const { data } = await apiClient.post<ApiResponse<ReentryRequest>>(
      `/companies/${id}/reentry`,
    );
    return data;
  },

  async submitPayment(
    id: string,
    payload: {
      method: string;
      reference?: string;
      idempotencyKey: string;
    },
  ) {
    const { data } = await apiClient.post<ApiResponse<CompanyPayment>>(
      `/companies/${id}/payments`,
      payload,
    );
    return data;
  },

  async listOperationRequests(id: string) {
    const { data } = await apiClient.get<ApiResponse<OperationRequest[]>>(
      `/companies/${id}/operation-requests`,
    );
    return data;
  },

  async createOperationRequest(
    id: string,
    payload: { type: "deactivate" | "reactivate"; reason?: string },
  ) {
    const { data } = await apiClient.post<ApiResponse<OperationRequest>>(
      `/companies/${id}/operation-requests`,
      payload,
    );
    return data;
  },

  /**
   * DELETE /companies/:id.
   *
   * Soft delete no backend. Apenas OWNER (COMPANY_DELETE).
   * O id é o companyId da sessão (empresa autenticada), nunca um valor
   * arbitrário escolhido pelo utilizador.
   */
  async deleteCompany(id: string) {
    const { data } = await apiClient.delete<ApiResponse<null>>(
      `/companies/${id}`,
    );
    return data;
  },
};

export default companyApi;