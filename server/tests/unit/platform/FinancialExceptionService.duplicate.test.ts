import { beforeEach, describe, expect, it, vi } from "vitest";

const { companyFindOne, lifecycleTx, findCurrent } = vi.hoisted(() => ({
  companyFindOne: vi.fn(),
  lifecycleTx: vi.fn(),
  findCurrent: vi.fn(),
}));

vi.mock("../../../src/modules/companies/models/Company.model", () => ({
  default: { findOne: companyFindOne, updateOne: vi.fn() },
}));

vi.mock("../../../src/modules/platform/models/FinancialException.model", () => ({
  default: {
    findOne: vi.fn(),
    create: vi.fn(),
    find: vi.fn(),
    updateOne: vi.fn(),
  },
}));

vi.mock(
  "../../../src/modules/companies/services/company-lifecycle-transaction",
  () => ({
    withCompanyLifecycleTransaction: lifecycleTx,
  }),
);

vi.mock("../../../src/modules/platform/services/SubscriptionService", () => ({
  default: { findCurrentByCompanyId: findCurrent },
}));

vi.mock("../../../src/modules/platform/services/PlatformAuditService", () => ({
  default: { record: vi.fn() },
}));

import FinancialExceptionService from "../../../src/modules/platform/services/FinancialExceptionService";
import { HttpMessages } from "../../../src/constants/http-messages";

describe("FinancialExceptionService duplicate key", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    companyFindOne.mockResolvedValue({
      _id: { toString: () => "507f1f77bcf86cd799439011" },
      timezone: "Europe/Lisbon",
    });
    findCurrent.mockResolvedValue({
      timezone: "Europe/Lisbon",
      cancelEffectiveAt: null,
    });
  });

  it("mapeia 11000 para FINANCIAL_EXCEPTION_EXISTS com HTTP 409", async () => {
    lifecycleTx.mockRejectedValue({ code: 11000, message: "E11000 duplicate" });

    await expect(
      FinancialExceptionService.grant({
        companyId: "507f1f77bcf86cd799439011",
        administratorId: "507f1f77bcf86cd799439012",
        reason: "Regularização",
        days: 3,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: HttpMessages.FINANCIAL_EXCEPTION_EXISTS,
    });
  });
});
