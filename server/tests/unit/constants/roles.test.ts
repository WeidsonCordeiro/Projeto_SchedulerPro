import { describe, expect, it } from "vitest";

import { Role, canManageUser } from "../../../src/constants/roles";

describe("canManageUser", () => {
  it("exige hierarquia estritamente superior", () => {
    expect(canManageUser(Role.OWNER, Role.ADMIN)).toBe(true);
    expect(canManageUser(Role.ADMIN, Role.MANAGER)).toBe(true);
    expect(canManageUser(Role.ADMIN, Role.OWNER)).toBe(false);
    expect(canManageUser(Role.ADMIN, Role.ADMIN)).toBe(false);
  });

  it("não permite gerir contas CLIENT", () => {
    expect(canManageUser(Role.OWNER, Role.CLIENT)).toBe(false);
    expect(canManageUser(Role.CLIENT, Role.EMPLOYEE)).toBe(false);
  });
});