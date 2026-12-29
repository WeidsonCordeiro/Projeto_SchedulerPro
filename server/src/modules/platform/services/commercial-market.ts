import {
  CommercialCountry,
  CommercialCurrency,
  PaymentMethod,
} from "../../../constants/platform";

export function currencyForCountry(
  country: string | null | undefined,
): CommercialCurrency | null {
  if (country === CommercialCountry.PT) {
    return CommercialCurrency.EUR;
  }
  if (country === CommercialCountry.BR) {
    return CommercialCurrency.BRL;
  }
  return null;
}

export function methodsForCountry(
  country: string | null | undefined,
): PaymentMethod[] {
  if (country === CommercialCountry.PT) {
    return [PaymentMethod.MBWAY, PaymentMethod.BANK_TRANSFER];
  }
  if (country === CommercialCountry.BR) {
    return [PaymentMethod.PIX];
  }
  return [];
}

export function isPaymentMethodAllowed(
  country: string | null | undefined,
  method: string,
): method is PaymentMethod {
  return methodsForCountry(country).includes(method as PaymentMethod);
}

export function amountsEqual(left: number, right: number): boolean {
  return Math.round(left * 100) === Math.round(right * 100);
}

export function isValidCommercialAmount(value: number): boolean {
  if (!Number.isFinite(value) || value <= 0) {
    return false;
  }
  const cents = Math.round(value * 100);
  return Math.abs(value * 100 - cents) < 1e-6;
}
