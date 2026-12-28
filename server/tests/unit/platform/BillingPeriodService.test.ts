import { describe, expect, it } from "vitest";
import BillingPeriodService from "../../../src/modules/platform/services/BillingPeriodService";
import { DateTime } from "luxon";

function utc(
  isoLocal: string,
  zone: string,
): Date {
  return DateTime.fromISO(isoLocal, { zone }).toJSDate();
}

function civil(
  instant: Date,
  zone: string,
): string {
  return DateTime.fromJSDate(instant, { zone }).toFormat("yyyy-LL-dd HH:mm");
}

describe("BillingPeriodService", () => {
  it("preserva o dia 31 de Janeiro até Março em Lisboa", () => {
    const start = utc("2027-01-31T10:00", "Europe/Lisbon");
    const february = BillingPeriodService.buildPeriod(start, "Europe/Lisbon", 31);
    const march = BillingPeriodService.buildPeriod(
      february.periodEnd,
      "Europe/Lisbon",
      31,
    );

    expect(civil(february.periodEnd, "Europe/Lisbon")).toBe("2027-02-28 10:00");
    expect(civil(march.periodEnd, "Europe/Lisbon")).toBe("2027-03-31 10:00");
  });

  it("usa 29 de Fevereiro em ano bissexto", () => {
    const start = utc("2028-01-31T10:00", "Europe/Lisbon");
    const february = BillingPeriodService.buildPeriod(start, "Europe/Lisbon", 31);
    expect(civil(february.periodEnd, "Europe/Lisbon")).toBe("2028-02-29 10:00");
  });

  it("respeita meses de 30 dias", () => {
    const start = utc("2027-03-31T10:00", "Europe/Lisbon");
    const april = BillingPeriodService.buildPeriod(start, "Europe/Lisbon", 31);
    expect(civil(april.periodEnd, "Europe/Lisbon")).toBe("2027-04-30 10:00");
  });

  it("mantém a hora local através da mudança de horário de verão", () => {
    const start = utc("2027-03-28T10:00", "Europe/Lisbon");
    const april = BillingPeriodService.buildPeriod(start, "Europe/Lisbon", 28);
    expect(civil(april.periodEnd, "Europe/Lisbon")).toBe("2027-04-28 10:00");
  });

  it("calcula o período no fuso de São Paulo", () => {
    const start = utc("2027-01-31T10:00", "America/Sao_Paulo");
    const february = BillingPeriodService.buildPeriod(
      start,
      "America/Sao_Paulo",
      31,
    );
    expect(civil(february.periodEnd, "America/Sao_Paulo")).toBe(
      "2027-02-28 10:00",
    );
  });

  it("inicia o primeiro período pago em trialEndsAt", () => {
    const confirmedAt = utc("2027-01-20T12:00", "Europe/Lisbon");
    const trialEndsAt = utc("2027-01-31T12:00", "Europe/Lisbon");
    const period = BillingPeriodService.resolveFirstPaidPeriod({
      confirmedAt,
      trialEndsAt,
      timezone: "Europe/Lisbon",
    });

    expect(period.periodStart.getTime()).toBe(trialEndsAt.getTime());
    expect(civil(period.periodEnd, "Europe/Lisbon")).toBe("2027-02-28 12:00");
  });

  it("aplica P9 no vencimento e depois da tolerância", () => {
    const due = utc("2027-02-10T10:00", "Europe/Lisbon");
    const duringGrace = BillingPeriodService.resolveRenewalPeriod({
      confirmedAt: utc("2027-02-12T10:00", "Europe/Lisbon"),
      currentPeriodEnd: due,
      timezone: "Europe/Lisbon",
      anchorDay: 10,
    });
    const afterGrace = BillingPeriodService.resolveRenewalPeriod({
      confirmedAt: utc("2027-02-20T10:00", "Europe/Lisbon"),
      currentPeriodEnd: due,
      timezone: "Europe/Lisbon",
      anchorDay: 10,
    });

    expect(duringGrace.periodStart.getTime()).toBe(due.getTime());
    expect(civil(afterGrace.periodStart, "Europe/Lisbon")).toBe(
      "2027-02-20 10:00",
    );
  });

  it("detecta sobreposição de períodos", () => {
    const first = {
      periodStart: utc("2027-01-10T10:00", "Europe/Lisbon"),
      periodEnd: utc("2027-02-10T10:00", "Europe/Lisbon"),
    };
    const overlap = {
      periodStart: utc("2027-02-09T10:00", "Europe/Lisbon"),
      periodEnd: utc("2027-03-09T10:00", "Europe/Lisbon"),
    };
    const next = {
      periodStart: utc("2027-02-10T10:00", "Europe/Lisbon"),
      periodEnd: utc("2027-03-10T10:00", "Europe/Lisbon"),
    };

    expect(BillingPeriodService.periodsOverlap(first, overlap)).toBe(true);
    expect(BillingPeriodService.periodsOverlap(first, next)).toBe(false);
  });
});
