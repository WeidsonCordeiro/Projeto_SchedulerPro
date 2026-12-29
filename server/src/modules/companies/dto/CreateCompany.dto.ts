/**
 * ==========================================================
 * Arquivo: CreateCompany.dto.ts
 * ==========================================================
 */

import { CompanyApprovalStatus } from "../../../constants/platform";

export interface CreateCompanyDto {
  name: string;
  timezone?: string;
  country?: "BR" | "PT";
  isActive?: boolean;
  approvalRequired?: boolean | null;
  approvalStatus?: CompanyApprovalStatus | null;
}
