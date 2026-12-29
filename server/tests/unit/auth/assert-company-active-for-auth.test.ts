import { beforeEach, describe, expect, it, vi } from "vitest";

const { assertCompanyAccess } = vi.hoisted(() => ({
  assertCompanyAccess: vi.fn(),
}));

vi.mock("../../../src/modules/platform/services/assertCompanyAccess", () => ({
  assertCompanyAccess,
}));

import { assertUserMayAuthenticateAgainstCompany } from "../../../src/modules/auth/utils/assert-company-active-for-auth";
import { Role } from "../../../src/constants/roles";
import { AppError } from "../../../src/errors/AppError";
import { HttpStatus } from "../../../src/constants/http-status";

describe("assertUserMayAuthenticateAgainstCompany", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assertCompanyAccess.mockResolvedValue(undefined);
  });

  it("permite OWNER com empresa desactivada", async () => {
    await expect(
      assertUserMayAuthenticateAgainstCompany(
        { role: Role.OWNER },
        { _id: { toString: () => "507f1f77bcf86cd799439011" }, isActive: false },
      ),
    ).resolves.toBeUndefined();
    expect(assertCompanyAccess).toHaveBeenCalledWith(
      expect.objectContaining({ operation: "AUTHENTICATE" }),
    );
  });

  it("bloqueia staff quando a política recusa a autenticação", async () => {
    assertCompanyAccess.mockRejectedValue(
      new AppError("blocked", HttpStatus.FORBIDDEN),
    );
    await expect(
      assertUserMayAuthenticateAgainstCompany(
        { role: Role.ADMIN },
        { _id: { toString: () => "507f1f77bcf86cd799439011" }, isActive: false },
      ),
    ).rejects.toBeInstanceOf(AppError);
  });

  it("falha quando empresa não existe", async () => {
    await expect(
      assertUserMayAuthenticateAgainstCompany({ role: Role.OWNER }, null),
    ).rejects.toBeInstanceOf(AppError);
  });
});
