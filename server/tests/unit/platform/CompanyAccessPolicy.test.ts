import { beforeEach, describe, expect, it, vi } from "vitest";

const { companyRepository, subscriptionService } = vi.hoisted(() => ({
  companyRepository: { findById: vi.fn() },
  subscriptionService: { findCurrentByCompanyId: vi.fn() },
}));

vi.mock("../../../src/modules/companies/repositories/CompanyRepository", () => ({
  default: companyRepository,
}));
vi.mock("../../../src/modules/platform/services/SubscriptionService", () => ({
  default: subscriptionService,
}));

import CompanyAccessPolicy from "../../../src/modules/platform/services/CompanyAccessPolicy";
import { Role } from "../../../src/constants/roles";

const companyId = "507f1f77bcf86cd799439011";

describe("CompanyAccessPolicy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("devolve LEGACY_COMMERCIAL_DATA_MISSING sem erro 500", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: null,
      approvalStatus: null,
    });
    subscriptionService.findCurrentByCompanyId.mockResolvedValue(null);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("LEGACY_COMMERCIAL_DATA_MISSING");
  });

  it("apresenta suspensão administrativa antes da financeira e preserva ambas", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: "PT",
      approvalStatus: "approved",
    });
    subscriptionService.findCurrentByCompanyId.mockResolvedValue({
      status: "active",
    });

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      adminSuspensionActive: true,
      financialSuspensionActive: true,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("ADMIN_SUSPENSION");
    expect(decision.reasons).toEqual(
      expect.arrayContaining(["ADMIN_SUSPENSION", "FINANCIAL_SUSPENSION"]),
    );
  });

  it("mantém o bloqueio financeiro depois de remover a suspensão administrativa", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: "PT",
      approvalStatus: "approved",
    });
    subscriptionService.findCurrentByCompanyId.mockResolvedValue({
      status: "active",
    });

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      adminSuspensionActive: false,
      financialSuspensionActive: true,
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("FINANCIAL_SUSPENSION");
    expect(decision.reasons).toEqual(["FINANCIAL_SUSPENSION"]);
  });

  it("permite PUBLIC_CANCEL_EXISTING com bloqueio comercial se a empresa existir", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: false,
      country: null,
      approvalStatus: null,
    });
    subscriptionService.findCurrentByCompanyId.mockResolvedValue(null);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "PUBLIC_CANCEL_EXISTING",
    });

    expect(decision.allowed).toBe(true);
  });

  it("não autoriza PUBLIC_CANCEL_EXISTING para empresa eliminada", async () => {
    companyRepository.findById.mockResolvedValue(null);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "PUBLIC_CANCEL_EXISTING",
    });

    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("COMPANY_NOT_FOUND");
  });

  it("preserva o acesso limitado do OWNER", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: false,
      country: null,
      approvalStatus: null,
    });
    subscriptionService.findCurrentByCompanyId.mockResolvedValue(null);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "OWNER_ADMIN_READ",
      user: { role: Role.OWNER, emailVerified: true, isActive: true },
    });

    expect(decision.allowed).toBe(true);
    expect(decision.ownerLimitedAccess).toBe(true);
  });
});
