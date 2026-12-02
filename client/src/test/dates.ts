import { DateTime } from "luxon";

/**
 * Instantes UTC sempre no futuro (relativos ao relógio do runner / CI).
 * Hora fixa 10:00Z para asserções estáveis em America/Sao_Paulo (07:00).
 */
export function futureAppointmentTimesUtc(
  daysAhead = 30,
  durationMinutes = 30,
): { startAt: string; endAt: string } {
  const start = DateTime.now()
    .plus({ days: daysAhead })
    .toUTC()
    .set({ hour: 10, minute: 0, second: 0, millisecond: 0 });
  const end = start.plus({ minutes: durationMinutes });
  return { startAt: start.toISO()!, endAt: end.toISO()! };
}