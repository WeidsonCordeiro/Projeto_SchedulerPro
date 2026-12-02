import { formatAppointmentTime } from "../../config/appointmentTime";
import { APPOINTMENT_STATUS_LABELS } from "../../config/appointmentStatus";
import {
  getServiceCalendarStyle,
  isTerminalAppointmentStatus,
} from "../../config/appointmentServiceColor";
import type { Appointment } from "../../types/appointment";
import AppointmentCalendarEventBody, {
  APPOINTMENT_CALENDAR_EVENT_SURFACE_CLASS,
} from "./AppointmentCalendarEventBody";

/** Estado não é mostrado na grelha horária (paridade com o mês). */
export function shouldShowTimeGridStatusText(_heightPx: number): boolean {
  return false;
}

interface CalendarTimeGridEventProps {
  appointment: Appointment;
  clientName: string;
  serviceName?: string;
  timezone: string;
  heightPx: number;
}

export default function CalendarTimeGridEvent({
  appointment,
  clientName,
  serviceName,
  timezone,
  heightPx: _heightPx,
}: CalendarTimeGridEventProps) {
  const statusLabel = APPOINTMENT_STATUS_LABELS[appointment.status];
  const timeLabel = formatAppointmentTime(appointment.startAt, timezone);
  const clientLabel = clientName;
  const serviceLabel = serviceName ?? "Serviço";
  const title = `${timeLabel}, ${clientLabel}, ${serviceLabel}, ${statusLabel}`;
  const ariaLabel = title;
  const serviceStyle = getServiceCalendarStyle(appointment.serviceId);
  const muted = isTerminalAppointmentStatus(appointment.status);

  return (
    <div
      className={`calendar-item ${APPOINTMENT_CALENDAR_EVENT_SURFACE_CLASS} calendar-week-event--time-grid h-100 w-100 overflow-hidden border-0${muted ? " calendar-event--muted" : ""}`}
      style={{
        backgroundColor: serviceStyle.backgroundColor,
        color: serviceStyle.color,
      }}
      aria-label={ariaLabel}
      title={title}
    >
      <AppointmentCalendarEventBody
        timeLabel={timeLabel}
        clientLabel={clientLabel}
        serviceLabel={serviceLabel}
        statusLabel={statusLabel}
        showStatusText={false}
      />
    </div>
  );
}