/** Conteúdo partilhado dos cartões de agendamento (Mês, Semana, Dia). */
export interface AppointmentCalendarEventBodyProps {
  timeLabel: string;
  clientLabel: string;
  serviceLabel: string;
  statusLabel: string;
  showClient?: boolean;
  showService?: boolean;
  showStatusText?: boolean;
}

export default function AppointmentCalendarEventBody({
  timeLabel,
  clientLabel,
  serviceLabel,
  statusLabel,
  showClient = true,
  showService = true,
  showStatusText = false,
}: AppointmentCalendarEventBodyProps) {
  return (
    <>
      <span className="calendar-event-time text-truncate d-block">{timeLabel}</span>
      {showClient ? (
        <span className="calendar-event-client text-truncate d-block">{clientLabel}</span>
      ) : (
        <span className="visually-hidden">{clientLabel}</span>
      )}
      {showService ? (
        <span className="calendar-event-service text-truncate d-block">{serviceLabel}</span>
      ) : (
        <span className="visually-hidden">{serviceLabel}</span>
      )}
      {showStatusText ? (
        <span className="calendar-event-status text-truncate d-block">{statusLabel}</span>
      ) : (
        <span className="visually-hidden">{statusLabel}</span>
      )}
    </>
  );
}

/** Tier comfortable na grelha do mês (pills). */
export const APPOINTMENT_CALENDAR_EVENT_SURFACE_CLASS =
  "calendar-week-event calendar-week-event--comfortable";
