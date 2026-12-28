import { describe, expect, it } from "vitest";
import {
  currencyForCountry,
  isPaymentMethodAllowed,
  isValidCommercialAmount,
} from "../../../src/modules/platform/services/commercial-market";

describe("commercial-market", () => {
  it("associa EUR a Portugal e BRL ao Brasil", () => {
    expect(currencyForCountry("PT")).toBe("EUR");
    expect(currencyForCountry("BR")).toBe("BRL");
    expect(currencyForCountry(null)).toBeNull();
  });

  it("restringe os métodos ao país", () => {
    expect(isPaymentMethodAllowed("PT", "mbway")).toBe(true);
    expect(isPaymentMethodAllowed("PT", "bank_transfer")).toBe(true);
    expect(isPaymentMethodAllowed("PT", "pix")).toBe(false);
    expect(isPaymentMethodAllowed("BR", "pix")).toBe(true);
    expect(isPaymentMethodAllowed("BR", "mbway")).toBe(false);
  });

  it("aceita apenas montantes com duas casas decimais", () => {
    expect(isValidCommercialAmount(49.99)).toBe(true);
    expect(isValidCommercialAmount(79.99)).toBe(true);
    expect(isValidCommercialAmount(49.999)).toBe(false);
    expect(isValidCommercialAmount(0)).toBe(false);
  });
});
