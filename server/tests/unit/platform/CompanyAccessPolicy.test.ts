import { beforeEach, describe, expect, it, vi } from "vitest";

const { companyRepository, subscriptionService, adminSuspensions, financialExceptions } =
  vi.hoisted(() => ({
    companyRepository: { findById: vi.fn() },
    subscriptionService: { findForAccess: vi.fn() },
    adminSuspensions: { findActive: vi.fn() },
    financialExceptions: { findValid: vi.fn() },
  }));

vi.mock("../../../src/modules/companies/repositories/CompanyRepository", () => ({
  default: companyRepository,
}));
vi.mock("../../../src/modules/platform/services/SubscriptionService", () => ({
  default: subscriptionService,
}));
vi.mock("../../../src/modules/platform/services/AdminSuspensionService", () => ({
  default: adminSuspensions,
}));
vi.mock("../../../src/modules/platform/services/FinancialExceptionService", () => ({
  default: financialExceptions,
}));

import CompanyAccessPolicy from "../../../src/modules/platform/services/CompanyAccessPolicy";
import { Role } from "../../../src/constants/roles";

const companyId = "507f1f77bcf86cd799439011";

describe("CompanyAccessPolicy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminSuspensions.findActive.mockResolvedValue(null);
    financialExceptions.findValid.mockResolvedValue(null);
  });

  it("devolve LEGACY_COMMERCIAL_DATA_MISSING sem erro 500", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: null,
      approvalStatus: null,
    });
    subscriptionService.findForAccess.mockResolvedValue(null);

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
    subscriptionService.findForAccess.mockResolvedValue({
      status: "active",
      timezone: "Europe/Lisbon",
      currentPeriodStart: new Date("2026-01-01T00:00:00.000Z"),
      currentPeriodEnd: new Date("2027-01-01T00:00:00.000Z"),
    });

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      adminSuspensionActive: true,
      financialSuspensionActive: true,
      evaluatedAt: new Date("2026-06-01T00:00:00.000Z"),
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
    subscriptionService.findForAccess.mockResolvedValue({
      status: "active",
      timezone: "Europe/Lisbon",
      currentPeriodStart: new Date("2026-01-01T00:00:00.000Z"),
      currentPeriodEnd: new Date("2027-01-01T00:00:00.000Z"),
    });

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      adminSuspensionActive: false,
      financialSuspensionActive: true,
      financialExceptionValid: false,
      evaluatedAt: new Date("2026-06-01T00:00:00.000Z"),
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
    subscriptionService.findForAccess.mockResolvedValue(null);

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

  it("bloqueia teste expirado depois da tolerância", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: "PT",
      approvalStatus: "approved",
    });
    subscriptionService.findForAccess.mockResolvedValue({
      status: "past_due",
      timezone: "Europe/Lisbon",
      trialEndsAt: new Date("2026-05-01T10:00:00.000Z"),
      graceEndsAt: new Date("2026-05-04T10:00:00.000Z"),
    });

    const duringGrace = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-05-03T10:00:00.000Z"),
    });
    expect(duringGrace.allowed).toBe(true);

    const afterGrace = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-05-04T10:00:00.000Z"),
    });
    expect(afterGrace.allowed).toBe(false);
    expect(afterGrace.reason).toBe("TRIAL_EXPIRED");
  });

  it("neutraliza TRIAL_EXPIRED com excepção financeira válida", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: "PT",
      approvalStatus: "approved",
    });
    subscriptionService.findForAccess.mockResolvedValue({
      status: "past_due",
      timezone: "Europe/Lisbon",
      trialEndsAt: new Date("2026-05-01T10:00:00.000Z"),
      graceEndsAt: new Date("2026-05-04T10:00:00.000Z"),
    });
    financialExceptions.findValid.mockResolvedValue({
      expiresAt: new Date("2026-05-10T10:00:00.000Z"),
    });

    const beforeExpiry = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-05-06T10:00:00.000Z"),
    });
    expect(beforeExpiry.allowed).toBe(true);
    expect(beforeExpiry.reasons).not.toContain("TRIAL_EXPIRED");
  });

  it("volta a bloquear TRIAL_EXPIRED no instante expiresAt", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: "PT",
      approvalStatus: "approved",
    });
    subscriptionService.findForAccess.mockResolvedValue({
      status: "past_due",
      timezone: "Europe/Lisbon",
      trialEndsAt: new Date("2026-05-01T10:00:00.000Z"),
      graceEndsAt: new Date("2026-05-04T10:00:00.000Z"),
    });
    financialExceptions.findValid.mockResolvedValue(null);

    const atExpiry = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-05-10T10:00:00.000Z"),
    });
    expect(atExpiry.allowed).toBe(false);
    expect(atExpiry.reason).toBe("TRIAL_EXPIRED");
  });

  it("neutraliza FINANCIAL_SUSPENSION de contrato pago com excepção válida", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: "PT",
      approvalStatus: "approved",
    });
    subscriptionService.findForAccess.mockResolvedValue({
      status: "past_due",
      timezone: "Europe/Lisbon",
      currentPeriodStart: new Date("2026-04-01T00:00:00.000Z"),
      currentPeriodEnd: new Date("2026-05-01T10:00:00.000Z"),
      graceEndsAt: new Date("2026-05-04T10:00:00.000Z"),
    });
    financialExceptions.findValid.mockResolvedValue({
      expiresAt: new Date("2026-05-10T10:00:00.000Z"),
    });

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-05-06T10:00:00.000Z"),
    });
    expect(decision.allowed).toBe(true);
    expect(decision.reasons).not.toContain("FINANCIAL_SUSPENSION");
  });

  it("preserva o acesso limitado do OWNER", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: false,
      country: null,
      approvalStatus: null,
    });
    subscriptionService.findForAccess.mockResolvedValue(null);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "OWNER_ADMIN_READ",
      user: { role: Role.OWNER, emailVerified: true, isActive: true },
    });

    expect(decision.allowed).toBe(true);
    expect(decision.ownerLimitedAccess).toBe(true);
  });

  it("bloqueia no instante cancelEffectiveAt e não trata cancelada como legado", async () => {
    companyRepository.findById.mockResolvedValue({
      _id: companyId,
      isActive: true,
      country: "PT",
      approvalStatus: "approved",
    });
    subscriptionService.findForAccess.mockResolvedValue({
      status: "active",
      timezone: "Europe/Lisbon",
      currentPeriodStart: new Date("2026-04-01T00:00:00.000Z"),
      currentPeriodEnd: new Date("2026-06-01T00:00:00.000Z"),
      cancelEffectiveAt: new Date("2026-06-01T00:00:00.000Z"),
    });

    const before = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-05-31T23:59:59.000Z"),
    });
    expect(before.allowed).toBe(true);

    const atEffective = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-06-01T00:00:00.000Z"),
    });
    expect(atEffective.allowed).toBe(false);
    expect(atEffective.reason).toBe("SUBSCRIPTION_CANCELLED");

    subscriptionService.findForAccess.mockResolvedValue({
      status: "cancelled",
      timezone: "Europe/Lisbon",
      cancelEffectiveAt: new Date("2026-06-01T00:00:00.000Z"),
    });
    const cancelled = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date("2026-06-02T00:00:00.000Z"),
    });
    expect(cancelled.reason).toBe("SUBSCRIPTION_CANCELLED");
    expect(cancelled.reasons).not.toContain("LEGACY_COMMERCIAL_DATA_MISSING");
  });
});
