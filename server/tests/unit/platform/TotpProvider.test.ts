import { describe, expect, it } from "vitest";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import PlatformTotpCrypto from "../../../src/providers/security/PlatformTotpCrypto";

describe("TotpProvider", () => {
  it("gera e valida um código TOTP", () => {
    const secret = TotpProvider.generateSecret();
    const code = TotpProvider.generateCode(secret);
    expect(TotpProvider.verify(secret, code)).toBe(true);
    expect(TotpProvider.verify(secret, "000000")).toBe(false);
  });

  it("cifra e decifra o segredo TOTP", () => {
    const secret = TotpProvider.generateSecret();
    const encrypted = PlatformTotpCrypto.encrypt(secret);
    expect(encrypted).not.toBe(secret);
    expect(PlatformTotpCrypto.decrypt(encrypted)).toBe(secret);
  });
});
