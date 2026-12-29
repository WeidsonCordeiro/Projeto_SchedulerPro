import { beforeEach, describe, expect, it, vi } from "vitest";

const { companyRepository, userRepository, lifecycleTx } = vi.hoisted(() => ({
  companyRepository: {
    findById: vi.fn(),
    activate: vi.fn(),
    deactivate: vi.fn(),
    touchAccessSerialization: vi.fn(),
  },
  userRepository: {
    suspendActiveNonOwnerStaffForCompanyDeactivation: vi.fn(),
    restoreUsersSuspendedByCompanyDeactivation: vi.fn(),
  },
  lifecycleTx: {
    withCompanyLifecycleTransaction: vi.fn(),
  },
}));

vi.mock("../../../src/modules/companies/repositories/CompanyRepository", () => ({
  default: companyRepository,
}));

vi.mock("../../../src/modules/users/repositories/UserRepository", () => ({
  default: userRepository,
}));

vi.mock(
  "../../../src/modules/companies/services/company-lifecycle-transaction",
  () => ({
    withCompanyLifecycleTransaction: lifecycleTx.withCompanyLifecycleTransaction,
  }),
);

vi.mock("../../../src/modules/platform/services/SubscriptionService", () => ({
  default: { findCurrentByCompanyId: vi.fn().mockResolvedValue(null) },
}));

vi.mock(
  "../../../src/modules/platform/services/IndependentOperationalBlockService",
  () => ({
    default: { hasIndependentBlock: vi.fn().mockResolvedValue(false) },
  }),
);

import CompanyService from "../../../src/modules/companies/services/CompanyService";

const companyId = "507f1f77bcf86cd799439011";
const activeCompany = {
  _id: { toString: () => companyId },
  id: companyId,
  name: "empresa",
  timezone: "Europe/Lisbon",
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const inactiveCompany = { ...activeCompany, isActive: false };

beforeEach(() => {
  vi.clearAllMocks();
  lifecycleTx.withCompanyLifecycleTransaction.mockImplementation(
    async (operation: (session: object) => Promise<unknown>) =>
      operation({}),
  );
  companyRepository.findById.mockResolvedValue(activeCompany);
  companyRepository.deactivate.mockResolvedValue(inactiveCompany);
  companyRepository.activate.mockResolvedValue(activeCompany);
  companyRepository.touchAccessSerialization.mockResolvedValue(activeCompany);
  userRepository.suspendActiveNonOwnerStaffForCompanyDeactivation.mockResolvedValue(3);
  userRepository.restoreUsersSuspendedByCompanyDeactivation.mockResolvedValue(3);
});

describe("CompanyService — lifecycle empresa", () => {
  it("recusa a desactivação directa pelo tenant", async () => {
    await expect(
      CompanyService.deactivate(companyId, companyId),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(companyRepository.deactivate).not.toHaveBeenCalled();
  });

  it("aplica a desactivação operacional e suspende staff", async () => {
    const result = await CompanyService.applyOperationalDeactivation(
      companyId,
      {} as never,
    );
    expect(result.isActive).toBe(false);
    expect(userRepository.suspendActiveNonOwnerStaffForCompanyDeactivation).toHaveBeenCalled();
  });

  it("recusa a reactivação directa pelo tenant", async () => {
    companyRepository.findById.mockResolvedValue(inactiveCompany);
    await expect(
      CompanyService.activate(companyId, companyId),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(companyRepository.activate).not.toHaveBeenCalled();
  });

  it("aplica a reactivação operacional e restaura suspensos", async () => {
    companyRepository.findById.mockResolvedValue(inactiveCompany);
    await CompanyService.applyOperationalReactivation(companyId, {} as never);
    expect(userRepository.restoreUsersSuspendedByCompanyDeactivation).toHaveBeenCalled();
  });

  it("não restaura funcionários quando o gancho simulado de bloqueio independente está activo", async () => {
    const IndependentOperationalBlockService = (
      await import("../../../src/modules/platform/services/IndependentOperationalBlockService")
    ).default;
    vi.mocked(IndependentOperationalBlockService.hasIndependentBlock).mockResolvedValueOnce(
      true,
    );
    companyRepository.findById.mockResolvedValue(inactiveCompany);
    await CompanyService.applyOperationalReactivation(companyId, {} as never);
    expect(
      userRepository.restoreUsersSuspendedByCompanyDeactivation,
    ).not.toHaveBeenCalled();
  });
});
