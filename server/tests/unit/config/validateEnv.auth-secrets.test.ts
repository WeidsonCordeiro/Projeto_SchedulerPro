import { afterEach, describe, expect, it, vi } from "vitest";

const REQUIRED = [
  "MONGO_URI",
  "JWT_SECRET",
  "REFRESH_SECRET",
  "RESET_PASSWORD_SECRET",
  "EMAIL_VERIFICATION_SECRET",
  "PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_KEYS",
  "PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION",
  "PLATFORM_JWT_SECRET",
  "PLATFORM_REFRESH_SECRET",
  "PLATFORM_TOTP_ENCRYPTION_KEY",
] as const;

describe("validateEnv — segredos de auth", () => {
  afterEach(() => {
    vi.resetModules();
    for (const name of REQUIRED) {
      process.env[name] = "vitest-placeholder-value";
    }
    process.env.PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_KEYS =
      '{"v1":"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="}';
    process.env.PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION = "v1";
    process.env.PLATFORM_TOTP_ENCRYPTION_KEY =
      "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
  });

  it("encerra o processo se RESET_PASSWORD_SECRET ou EMAIL_VERIFICATION_SECRET faltarem", async () => {
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation((() => undefined) as typeof process.exit);

    delete process.env.RESET_PASSWORD_SECRET;

    await import("../../../src/config/validateEnv");

    const { validateEnv } = await import("../../../src/config/validateEnv");
    validateEnv();

    expect(exit).toHaveBeenCalledWith(1);
    exit.mockRestore();
  });
});