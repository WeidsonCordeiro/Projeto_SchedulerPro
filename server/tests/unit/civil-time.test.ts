import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import {
  addCivilDays,
  addCivilMonths,
  computeTrialEndsAt,
  resolveCivilDateTime,
} from "../../src/utils/civil-time";

function utc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): Date {
  return DateTime.utc(year, month, day, hour, minute).toJSDate();
}

function localIso(instant: Date, timezone: string): string | null {
  return DateTime.fromJSDate(instant, { zone: timezone }).toISO();
}

describe("SCHEDULERPRO_CIVIL_TIME_V1", () => {
  it("soma 30 dias civis em Europe/Lisbon sem atravessar mudança de hora", () => {
    const start = DateTime.fromObject(
      { year: 2026, month: 1, day: 10, hour: 15 },
      { zone: "Europe/Lisbon" },
    ).toJSDate();

    const end = computeTrialEndsAt(start, "Europe/Lisbon");
    expect(localIso(end, "Europe/Lisbon")).toBe("2026-02-09T15:00:00.000+00:00");
  });

  it("preserva a hora local ao atravessar o início do horário de verão em Lisboa", () => {
    const start = DateTime.fromObject(
      { year: 2026, month: 3, day: 10, hour: 15 },
      { zone: "Europe/Lisbon" },
    ).toJSDate();

    const end = computeTrialEndsAt(start, "Europe/Lisbon");
    const localEnd = DateTime.fromJSDate(end, { zone: "Europe/Lisbon" });
    expect(localEnd.hour).toBe(15);
    expect(localEnd.toISODate()).toBe("2026-04-09");
    expect(end.toISOString()).toBe("2026-04-09T14:00:00.000Z");
    expect(end.getTime() - start.getTime()).not.toBe(30 * 24 * 60 * 60 * 1000);
    expect(end.getTime() - start.getTime()).toBe(
      30 * 24 * 60 * 60 * 1000 - 60 * 60 * 1000,
    );
  });

  it("avança um horário local inexistente em Lisboa para o primeiro instante válido", () => {
    const resolved = resolveCivilDateTime(
      {
        year: 2026,
        month: 3,
        day: 29,
        hour: 1,
        minute: 30,
        second: 0,
        millisecond: 0,
      },
      "Europe/Lisbon",
    );

    expect(localIso(resolved, "Europe/Lisbon")).toBe(
      "2026-03-29T02:00:00.000+01:00",
    );
  });

  it("escolhe o UTC mais cedo num horário local ambíguo em Lisboa", () => {
    const resolved = resolveCivilDateTime(
      {
        year: 2026,
        month: 10,
        day: 25,
        hour: 1,
        minute: 30,
        second: 0,
        millisecond: 0,
      },
      "Europe/Lisbon",
    );

    expect(resolved.toISOString()).toBe("2026-10-25T00:30:00.000Z");
  });

  it.each([
    "America/Sao_Paulo",
    "America/Manaus",
    "America/Fortaleza",
    "America/Recife",
    "America/Belem",
    "America/Cuiaba",
    "America/Porto_Velho",
    "America/Rio_Branco",
    "America/Noronha",
  ])("soma 30 dias civis no fuso brasileiro %s", (timezone) => {
    const start = DateTime.fromObject(
      { year: 2026, month: 6, day: 1, hour: 9, minute: 15 },
      { zone: timezone },
    ).toJSDate();
    const end = addCivilDays(start, 30, timezone);
    const localEnd = DateTime.fromJSDate(end, { zone: timezone });
    expect(localEnd.hour).toBe(9);
    expect(localEnd.minute).toBe(15);
    expect(localEnd.toISODate()).toBe("2026-07-01");
  });

  it("trata o fim de mês e o ano bissexto", () => {
    const leap = addCivilDays(utc(2024, 2, 28, 12), 1, "UTC");
    expect(localIso(leap, "UTC")).toBe("2024-02-29T12:00:00.000Z");

    const nonLeap = addCivilDays(utc(2025, 2, 28, 12), 1, "UTC");
    expect(localIso(nonLeap, "UTC")).toBe("2025-03-01T12:00:00.000Z");
  });

  it("preserva o dia âncora depois de meses curtos", () => {
    const january31 = DateTime.fromObject(
      { year: 2026, month: 1, day: 31, hour: 10 },
      { zone: "Europe/Lisbon" },
    ).toJSDate();

    const february = addCivilMonths(january31, 1, "Europe/Lisbon", 31);
    const march = addCivilMonths(january31, 2, "Europe/Lisbon", 31);

    expect(DateTime.fromJSDate(february, { zone: "Europe/Lisbon" }).toISODate()).toBe(
      "2026-02-28",
    );
    expect(DateTime.fromJSDate(march, { zone: "Europe/Lisbon" }).toISODate()).toBe(
      "2026-03-31",
    );
  });
});
