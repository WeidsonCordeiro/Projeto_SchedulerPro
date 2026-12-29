import { beforeEach, describe, expect, it, vi } from "vitest";

const { companyFindOne, suspensionFindOne, suspensionCreate, lifecycleTx } =
  vi.hoisted(() => ({
    companyFindOne: vi.fn(),
    suspensionFindOne: vi.fn(),
    suspensionCreate: vi.fn(),
    lifecycleTx: vi.fn(),
  }));

vi.mock("../../../src/modules/companies/models/Company.model", () => ({
  default: { findOne: companyFindOne, updateOne: vi.fn() },
}));

vi.mock("../../../src/modules/platform/models/AdminSuspension.model", () => ({
  default: {
    findOne: suspensionFindOne,
    create: suspensionCreate,
    find: vi.fn(),
    findOneAndUpdate: vi.fn(),
  },
}));

vi.mock(
  "../../../src/modules/companies/services/company-lifecycle-transaction",
  () => ({
    withCompanyLifecycleTransaction: lifecycleTx,
  }),
);

vi.mock("../../../src/modules/platform/services/PlatformAuditService", () => ({
  default: { record: vi.fn() },
}));

import AdminSuspensionService from "../../../src/modules/platform/services/AdminSuspensionService";
import { HttpMessages } from "../../../src/constants/http-messages";

describe("AdminSuspensionService duplicate key", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    companyFindOne.mockResolvedValue({
      _id: { toString: () => "507f1f77bcf86cd799439011" },
    });
  });

  it("mapeia 11000 para ADMIN_SUSPENSION_EXISTS com HTTP 409", async () => {
    lifecycleTx.mockRejectedValue({ code: 11000, message: "E11000 duplicate" });

    await expect(
      AdminSuspensionService.suspend({
        companyId: "507f1f77bcf86cd799439011",
        administratorId: "507f1f77bcf86cd799439012",
        reason: "Revisão",
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: HttpMessages.ADMIN_SUSPENSION_EXISTS,
    });
  });

  it("não converte outros erros de persistência em conflito", async () => {
    lifecycleTx.mockRejectedValue({ code: 50, message: "maxTimeMSExpired" });

    await expect(
      AdminSuspensionService.suspend({
        companyId: "507f1f77bcf86cd799439011",
        administratorId: "507f1f77bcf86cd799439012",
        reason: "Revisão",
      }),
    ).rejects.toMatchObject({ code: 50 });
  });
});
