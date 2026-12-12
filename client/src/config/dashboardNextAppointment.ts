import type { Appointment } from "../types/appointment";

const OPERATIONAL_STATUSES = new Set<Appointment["status"]>([
  "scheduled",
  "confirmed",
]);

/**
 * Primeiro agendamento do dia ainda relevante para atendimento:
 * status operável e horário de início ainda não passou (ou igual a agora).
 */
export function findNextOperationalAppointmentId(
  appointments: Appointment[],
  nowISO: string,
): string | null {
  const nowMs = new Date(nowISO).getTime();
  if (!Number.isFinite(nowMs)) {
    return null;
  }

  for (const appointment of appointments) {
    if (!OPERATIONAL_STATUSES.has(appointment.status)) {
      continue;
    }
    const startMs = new Date(appointment.startAt).getTime();
    if (!Number.isFinite(startMs)) {
      continue;
    }
    if (startMs >= nowMs) {
      return appointment.id;
    }
  }

  return null;
}