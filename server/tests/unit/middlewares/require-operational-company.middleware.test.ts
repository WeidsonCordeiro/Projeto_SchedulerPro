import { beforeEach, describe, expect, it, vi } from "vitest";

const { assertCompanyAccess } = vi.hoisted(() => ({
  assertCompanyAccess: vi.fn(),
}));

vi.mock("../../../src/modules/platform/services/assertCompanyAccess", () => ({
  assertCompanyAccess,
}));

import RequireOperationalCompanyMiddleware from "../../../src/middlewares/require-operational-company.middleware";
import { AppError } from "../../../src/errors/AppError";
import { HttpMessages } from "../../../src/constants/http-messages";

describe("RequireOperationalCompanyMiddleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    assertCompanyAccess.mockResolvedValue(undefined);
  });

  it("rejeita pedido sem utilizador autenticado", async () => {
    const next = vi.fn();
    await expect(
      RequireOperationalCompanyMiddleware.requireOperationalCompany(
        {} as never,
        {} as never,
        next,
      ),
    ).rejects.toBeInstanceOf(AppError);
    expect(next).not.toHaveBeenCalled();
  });

  it("continua quando a política autoriza a operação", async () => {
    const next = vi.fn();
    const req = { user: { companyId: "507f1f77bcf86cd799439011" } } as never;
    await RequireOperationalCompanyMiddleware.requireOperationalCompany(
      req,
      {} as never,
      next,
    );
    expect(assertCompanyAccess).toHaveBeenCalledWith(
      expect.objectContaining({ operation: "TENANT_OPERATE" }),
    );
    expect(next).toHaveBeenCalledOnce();
  });

  it("bloqueia operações quando a política recusa", async () => {
    assertCompanyAccess.mockRejectedValue(
      new AppError(HttpMessages.COMPANY_INACTIVE_OPERATION, 403),
    );
    const next = vi.fn();
    const req = { user: { companyId: "507f1f77bcf86cd799439011" } } as never;
    await expect(
      RequireOperationalCompanyMiddleware.requireOperationalCompany(
        req,
        {} as never,
        next,
      ),
    ).rejects.toMatchObject({
      message: HttpMessages.COMPANY_INACTIVE_OPERATION,
      statusCode: 403,
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("permite ao OWNER consultar com a empresa desactivada na excepção de notificações", async () => {
    const next = vi.fn();
    const req = {
      user: { companyId: "507f1f77bcf86cd799439011", role: "OWNER" },
    } as never;
    await RequireOperationalCompanyMiddleware.requireOperationalCompanyOrOwner(
      req,
      {} as never,
      next,
    );
    expect(assertCompanyAccess).toHaveBeenCalledWith(
      expect.objectContaining({ operation: "OWNER_ADMIN_READ" }),
    );
    expect(next).toHaveBeenCalledOnce();
  });

  it("bloqueia ADMIN na excepção de notificações quando a política recusa", async () => {
    assertCompanyAccess.mockRejectedValue(
      new AppError(HttpMessages.COMPANY_INACTIVE_OPERATION, 403),
    );
    const next = vi.fn();
    const req = {
      user: { companyId: "507f1f77bcf86cd799439011", role: "ADMIN" },
    } as never;
    await expect(
      RequireOperationalCompanyMiddleware.requireOperationalCompanyOrOwner(
        req,
        {} as never,
        next,
      ),
    ).rejects.toMatchObject({
      message: HttpMessages.COMPANY_INACTIVE_OPERATION,
      statusCode: 403,
    });
    expect(next).not.toHaveBeenCalled();
  });
});
