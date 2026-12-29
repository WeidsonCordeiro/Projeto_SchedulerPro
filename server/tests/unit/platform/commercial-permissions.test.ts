import { describe, expect, it } from "vitest";
import { Permission } from "../../../src/constants/permissions";
import {
  ALL_PLATFORM_PERMISSIONS,
  PlatformPermission,
} from "../../../src/constants/platform";
import { RolePermissions } from "../../../src/constants/rbac";
import { Role } from "../../../src/constants/roles";

describe("permissões comerciais", () => {
  it("dá leitura e submissão de pagamentos só ao OWNER", () => {
    expect(RolePermissions[Role.OWNER]).toEqual(
      expect.arrayContaining([
        Permission.COMPANY_BILLING_READ,
        Permission.COMPANY_PAYMENT_SUBMIT,
        Permission.COMPANY_SUBSCRIPTION_CANCEL,
        Permission.COMPANY_REENTRY_REQUEST,
      ]),
    );

    for (const role of [Role.ADMIN, Role.MANAGER, Role.EMPLOYEE, Role.CLIENT]) {
      expect(RolePermissions[role]).not.toContain(Permission.COMPANY_BILLING_READ);
      expect(RolePermissions[role]).not.toContain(
        Permission.COMPANY_PAYMENT_SUBMIT,
      );
      expect(RolePermissions[role]).not.toContain(
        Permission.COMPANY_SUBSCRIPTION_CANCEL,
      );
      expect(RolePermissions[role]).not.toContain(
        Permission.COMPANY_REENTRY_REQUEST,
      );
    }
  });

  it("inclui as permissões de consulta comercial no administrador inicial", () => {
    expect(ALL_PLATFORM_PERMISSIONS).toEqual(
      expect.arrayContaining([
        PlatformPermission.PLATFORM_PRICE_READ,
        PlatformPermission.PLATFORM_PRICE_UPDATE,
        PlatformPermission.PLATFORM_PAYMENT_READ,
        PlatformPermission.PLATFORM_PAYMENT_RECORD,
        PlatformPermission.PLATFORM_SUBSCRIPTION_READ,
        PlatformPermission.PLATFORM_FOUNDER_READ,
        PlatformPermission.PLATFORM_REENTRY_REVIEW,
      ]),
    );
  });
});
