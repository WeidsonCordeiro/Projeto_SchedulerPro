import { describe, expect, it } from "vitest";
import { resolveCancellationEffectiveAt } from "../../../src/modules/platform/services/cancellation-date";

describe("resolveCancellationEffectiveAt", () => {
  const now = new Date("2026-02-07T10:00:00.000Z");

  it("cancela de imediato no trial sem pagamento confirmado", () => {
    const decision = resolveCancellationEffectiveAt({
      now,
      subscriptionPeriodEnd: null,
      confirmedPayments: [],
    });
    expect(decision).toEqual({
      ok: true,
      immediate: true,
      cancelEffectiveAt: now,
    });
  });

  it("usa o fim do último período pago, incluindo renovação antecipada", () => {
    const decision = resolveCancellationEffectiveAt({
      now,
      subscriptionPeriodEnd: new Date("2026-03-10T00:00:00.000Z"),
      confirmedPayments: [
        {
          periodStart: new Date("2026-01-10T00:00:00.000Z"),
          periodEnd: new Date("2026-02-10T00:00:00.000Z"),
        },
        {
          periodStart: new Date("2026-02-10T00:00:00.000Z"),
          periodEnd: new Date("2026-03-10T00:00:00.000Z"),
        },
      ],
    });
    expect(decision).toEqual({
      ok: true,
      immediate: false,
      cancelEffectiveAt: new Date("2026-03-10T00:00:00.000Z"),
    });
  });

  it("cancela de imediato em past_due sem período pago vigente", () => {
    const decision = resolveCancellationEffectiveAt({
      now,
      subscriptionPeriodEnd: new Date("2026-02-01T00:00:00.000Z"),
      confirmedPayments: [
        {
          periodStart: new Date("2026-01-01T00:00:00.000Z"),
          periodEnd: new Date("2026-02-01T00:00:00.000Z"),
        },
      ],
    });
    expect(decision.ok).toBe(true);
    if (decision.ok) {
      expect(decision.immediate).toBe(true);
    }
  });

  it("recusa períodos inconsistentes", () => {
    const decision = resolveCancellationEffectiveAt({
      now,
      subscriptionPeriodEnd: new Date("2026-03-10T00:00:00.000Z"),
      confirmedPayments: [
        {
          periodStart: new Date("2026-01-10T00:00:00.000Z"),
          periodEnd: new Date("2026-02-10T00:00:00.000Z"),
        },
      ],
    });
    expect(decision.ok).toBe(false);
  });
});
