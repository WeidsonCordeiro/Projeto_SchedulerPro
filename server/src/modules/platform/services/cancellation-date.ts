export interface ConfirmedPaidPeriod {
  periodStart: Date | null;
  periodEnd: Date | null;
}

export type CancellationDateDecision =
  | { ok: true; immediate: boolean; cancelEffectiveAt: Date }
  | { ok: false };

function periodsOverlap(
  left: { periodStart: Date; periodEnd: Date },
  right: { periodStart: Date; periodEnd: Date },
): boolean {
  return (
    left.periodStart.getTime() < right.periodEnd.getTime() &&
    left.periodEnd.getTime() > right.periodStart.getTime()
  );
}

/**
 * A data efectiva é o fim do último período pago confirmado ainda por
 * decorrer. Sem período pago vigente ou futuro, o cancelamento é imediato.
 * Períodos inconsistentes ou sobrepostos não produzem uma data inventada.
 */
export function resolveCancellationEffectiveAt(input: {
  now: Date;
  subscriptionPeriodEnd: Date | null;
  confirmedPayments: ConfirmedPaidPeriod[];
}): CancellationDateDecision {
  const dated: Array<{ periodStart: Date; periodEnd: Date }> = [];

  for (const payment of input.confirmedPayments) {
    if (!payment.periodStart || !payment.periodEnd) {
      return { ok: false };
    }
    if (payment.periodEnd.getTime() <= payment.periodStart.getTime()) {
      return { ok: false };
    }
    dated.push({
      periodStart: payment.periodStart,
      periodEnd: payment.periodEnd,
    });
  }

  for (let index = 0; index < dated.length; index += 1) {
    for (let other = index + 1; other < dated.length; other += 1) {
      if (periodsOverlap(dated[index], dated[other])) {
        return { ok: false };
      }
    }
  }

  if (dated.length === 0) {
    if (input.subscriptionPeriodEnd) {
      return { ok: false };
    }
    return { ok: true, immediate: true, cancelEffectiveAt: input.now };
  }

  const lastPaidEnd = dated.reduce(
    (latest, period) =>
      period.periodEnd.getTime() > latest.getTime() ? period.periodEnd : latest,
    dated[0].periodEnd,
  );

  if (
    !input.subscriptionPeriodEnd ||
    input.subscriptionPeriodEnd.getTime() !== lastPaidEnd.getTime()
  ) {
    return { ok: false };
  }

  if (lastPaidEnd.getTime() > input.now.getTime()) {
    return { ok: true, immediate: false, cancelEffectiveAt: lastPaidEnd };
  }

  return { ok: true, immediate: true, cancelEffectiveAt: input.now };
}
