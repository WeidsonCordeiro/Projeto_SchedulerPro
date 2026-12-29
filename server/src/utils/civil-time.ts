import { DateTime } from "luxon";
import { isValidIanaTimezone } from "./timezone";

export const CIVIL_TIME_CONVENTION = "SCHEDULERPRO_CIVIL_TIME_V1";
export const TRIAL_CALENDAR_DAYS = 30;
export const TRIAL_EXTENSION_MAX_DAYS_PER_GRANT = 15;
export const TRIAL_EXTENSION_MAX_DAYS_TOTAL = 30;

export interface CivilDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

function assertTimezone(timezone: string): void {
  if (!isValidIanaTimezone(timezone)) {
    throw new Error("Timezone IANA inválido.");
  }
}

function toCivil(instant: Date, timezone: string): CivilDateTime {
  const local = DateTime.fromJSDate(instant, { zone: timezone });
  return {
    year: local.year,
    month: local.month,
    day: local.day,
    hour: local.hour,
    minute: local.minute,
    second: local.second,
    millisecond: local.millisecond,
  };
}

function matchesCivil(local: DateTime, civil: CivilDateTime): boolean {
  return (
    local.isValid &&
    local.year === civil.year &&
    local.month === civil.month &&
    local.day === civil.day &&
    local.hour === civil.hour &&
    local.minute === civil.minute &&
    local.second === civil.second &&
    local.millisecond === civil.millisecond
  );
}

function naiveUtcMillis(civil: CivilDateTime): number {
  return Date.UTC(
    civil.year,
    civil.month - 1,
    civil.day,
    civil.hour,
    civil.minute,
    civil.second,
    civil.millisecond,
  );
}

function findMatchingUtcMillis(
  civil: CivilDateTime,
  timezone: string,
): number[] {
  const naive = naiveUtcMillis(civil);
  const offsets = new Set<number>();

  for (let hour = -36; hour <= 36; hour += 1) {
    offsets.add(
      DateTime.fromMillis(naive + hour * 3_600_000, { zone: timezone }).offset,
    );
  }

  const matches = new Set<number>();
  for (const offsetMinutes of offsets) {
    const utc = naive - offsetMinutes * 60_000;
    const local = DateTime.fromMillis(utc, { zone: timezone });
    if (matchesCivil(local, civil)) {
      matches.add(utc);
    }
  }

  return [...matches].sort((left, right) => left - right);
}

function addCivilMinutes(civil: CivilDateTime, minutes: number): CivilDateTime {
  const shifted = DateTime.utc(
    civil.year,
    civil.month,
    civil.day,
    civil.hour,
    civil.minute,
    civil.second,
    civil.millisecond,
  ).plus({ minutes });

  return {
    year: shifted.year,
    month: shifted.month,
    day: shifted.day,
    hour: shifted.hour,
    minute: shifted.minute,
    second: shifted.second,
    millisecond: shifted.millisecond,
  };
}

/**
 * Resolve um horário civil no fuso IANA segundo SCHEDULERPRO_CIVIL_TIME_V1.
 * Horário inexistente avança até ao primeiro instante válido.
 * Horário ambíguo escolhe o UTC mais cedo.
 */
export function resolveCivilDateTime(
  civil: CivilDateTime,
  timezone: string,
): Date {
  assertTimezone(timezone);

  let candidate = { ...civil };
  for (let step = 0; step <= 180; step += 1) {
    const matches = findMatchingUtcMillis(candidate, timezone);
    if (matches.length > 0) {
      return new Date(matches[0]);
    }
    candidate = addCivilMinutes(candidate, 1);
  }

  throw new Error("Não foi possível resolver o horário civil.");
}

export function addCivilDays(
  instant: Date,
  days: number,
  timezone: string,
): Date {
  assertTimezone(timezone);
  const local = toCivil(instant, timezone);
  const shiftedDate = DateTime.utc(local.year, local.month, local.day).plus({
    days,
  });

  return resolveCivilDateTime(
    {
      year: shiftedDate.year,
      month: shiftedDate.month,
      day: shiftedDate.day,
      hour: local.hour,
      minute: local.minute,
      second: local.second,
      millisecond: local.millisecond,
    },
    timezone,
  );
}

export function addCivilMonths(
  instant: Date,
  months: number,
  timezone: string,
  anchorDay: number,
): Date {
  assertTimezone(timezone);
  const local = toCivil(instant, timezone);
  const shiftedMonth = DateTime.utc(local.year, local.month, 1).plus({ months });
  const lastDay = shiftedMonth.daysInMonth ?? 28;
  const day = Math.min(anchorDay, lastDay);

  return resolveCivilDateTime(
    {
      year: shiftedMonth.year,
      month: shiftedMonth.month,
      day,
      hour: local.hour,
      minute: local.minute,
      second: local.second,
      millisecond: local.millisecond,
    },
    timezone,
  );
}

export function computeTrialEndsAt(
  trialStartedAt: Date,
  timezone: string,
): Date {
  return addCivilDays(trialStartedAt, TRIAL_CALENDAR_DAYS, timezone);
}
