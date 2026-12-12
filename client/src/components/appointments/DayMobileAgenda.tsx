import { useMemo } from "react";
import { DateTime } from "luxon";
import {
  appointmentsForDay,
  computeDayHourRange,
  isSlotHourInPast,
} from "../../config/appointmentCalendar";
import { formatWeekdayDate } from "../../config/appointmentTime";
import type { AppointmentStatusAction } from "../../config/appointmentStatus";
import type { PendingAppointmentStatusAction } from "../../hooks/useAppointmentStatusActions";
import { useAppSelector } from "../../store";
import { selectCompanyTimezone } from "../../store/slices/companySlice";
import AppointmentCalendarItem from "./AppointmentCalendarItem";
import AppointmentStatusActionButtons from "./AppointmentStatusActionButtons";
import EmptyState from "../common/EmptyState";
import type { Appointment } from "../../types/appointment";

export interface DayMobileAgendaProps {
  currentDateKey: string;
  appointments: Appointment[];
  clientNames: Map<string, string>;
  serviceNames: Map<string, string>;
  todayKey: string;
  canCreate: boolean;
  onAppointmentClick: (appointment: Appointment) => void;
  onSlotClick: (dateKey: string, hour: number) => void;
  canStatus?: boolean;
  pendingStatusAction?: PendingAppointmentStatusAction | null;
  onStatusAction?: (
    appointment: Appointment,
    action: AppointmentStatusAction,
  ) => void;
  uiNowISO?: string;
  nextHighlightAppointmentId?: string | null;
}

export default function DayMobileAgenda({
  currentDateKey,
  appointments,
  clientNames,
  serviceNames,
  todayKey,
  canCreate,
  onAppointmentClick,
  onSlotClick,
  canStatus = false,
  pendingStatusAction = null,
  onStatusAction,
  uiNowISO,
  nextHighlightAppointmentId = null,
}: DayMobileAgendaProps) {
  const timezone = useAppSelector(selectCompanyTimezone);
  const todayKeyResolved = useMemo(
    () => todayKey || (DateTime.now().setZone(timezone).toISODate() ?? ""),
    [todayKey, timezone],
  );

  const dayAppointments = useMemo(() => {
    const list = appointmentsForDay(appointments, currentDateKey, timezone);
    return [...list].sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );
  }, [appointments, currentDateKey, timezone]);

  const hourRange = useMemo(
    () => computeDayHourRange(dayAppointments, timezone),
    [dayAppointments, timezone],
  );

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let h = hourRange.startHour; h < hourRange.endHour; h++) {
      list.push(h);
    }
    return list;
  }, [hourRange]);

  const showHourSection = canCreate && currentDateKey >= todayKeyResolved;
  const dayTitleId = `day-agenda-title-${currentDateKey}`;
  const hoursTitleId = `day-agenda-hours-${currentDateKey}`;

  return (
    <section
      className="day-mobile-agenda"
      data-testid="day-mobile-agenda"
      aria-labelledby={dayTitleId}
    >
      <header className="day-mobile-agenda-header">
        <h2 id={dayTitleId} className="h6 mb-0">
          {formatWeekdayDate(currentDateKey, timezone)}
        </h2>
      </header>

      {dayAppointments.length === 0 ? (
        <EmptyState
          title="Sem marcações neste dia"
          description={
            showHourSection
              ? "Escolha um horário abaixo para criar um agendamento."
              : "Não existem agendamentos para este dia."
          }
        />
      ) : (
        <ol className="day-mobile-agenda-list list-unstyled day-mobile-agenda-appointments mb-0">
          {dayAppointments.map((appt) => {
            const isNext = appt.id === nextHighlightAppointmentId;
            const pending =
              pendingStatusAction?.id === appt.id
                ? pendingStatusAction.action
                : null;

            return (
              <li
                key={appt.id}
                className={`day-mobile-agenda-entry${isNext ? " day-mobile-agenda-entry--next" : ""}`}
                data-testid={isNext ? "day-next-appointment-entry" : undefined}
              >
                <AppointmentCalendarItem
                  appointment={appt}
                  clientName={clientNames.get(appt.clientId)}
                  serviceName={serviceNames.get(appt.serviceId)}
                  showStatusText
                  onClick={() => onAppointmentClick(appt)}
                />
                {onStatusAction && (
                  <AppointmentStatusActionButtons
                    appointment={appt}
                    canStatus={canStatus}
                    pendingAction={pending}
                    uiNowISO={uiNowISO}
                    size="touch"
                    onStatusAction={onStatusAction}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}

      {showHourSection && (
        <section
          className="day-mobile-agenda-hours"
          aria-labelledby={hoursTitleId}
        >
          <h3 id={hoursTitleId} className="day-mobile-agenda-hours-title h6">
            Horários
          </h3>
          <div
            className="day-mobile-agenda-hours-slots"
            role="group"
            aria-label="Horários disponíveis para novo agendamento"
          >
          {hours.map((hour) => {
            const past = isSlotHourInPast(currentDateKey, hour, timezone);
            const label = `${String(hour).padStart(2, "0")}:00`;

            if (past) {
              return (
                <div
                  key={hour}
                  className="day-mobile-hour-slot btn btn-sm btn-outline-secondary disabled opacity-50"
                  aria-disabled="true"
                  data-hour={hour}
                >
                  {label}
                </div>
              );
            }

            return (
              <button
                key={hour}
                type="button"
                className="day-mobile-hour-slot btn btn-sm btn-outline-primary"
                data-hour={hour}
                onClick={() => onSlotClick(currentDateKey, hour)}
              >
                {label}
              </button>
            );
          })}
          </div>
        </section>
      )}
    </section>
  );
}