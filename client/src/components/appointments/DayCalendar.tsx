import { useCallback, useMemo } from "react";
import { DateTime } from "luxon";
import {
  appointmentsForDay,
  computeDayLayout,
  computeDayHourRange,
  isSlotHourInPast,
} from "../../config/appointmentCalendar";
import { formatWeekdayDate } from "../../config/appointmentTime";
import { computeNowLineTopPx } from "../../config/calendarNowLine";
import { useAppSelector } from "../../store";
import { selectCompanyTimezone } from "../../store/slices/companySlice";
import {
  collapseDenseDayLayout,
  computeTimeGridEventRects,
  resolveDenseTimeGridHourHeightPx,
  timeGridEventAnchorTierClass,
  useTimeGridHourHeightPx,
} from "../../config/calendarTimeGridLayout";
import CalendarNowLine from "./CalendarNowLine";
import CalendarTimeGridEvent from "./CalendarTimeGridEvent";
import type { Appointment } from "../../types/appointment";

/**
 * Calendário diário: eixo de horas + agendamentos posicionados.
 */
interface DayCalendarProps {
  currentDateKey: string;
  appointments: Appointment[];
  clientNames: Map<string, string>;
  serviceNames: Map<string, string>;
  onAppointmentClick: (appointment: Appointment, anchor: HTMLElement) => void;
  onSlotClick: (dateKey: string, hour: number) => void;
  /** Data de hoje no calendário local da empresa ("AAAA-MM-DD"). */
  todayKey?: string;
}

export default function DayCalendar({
  currentDateKey,
  appointments,
  clientNames,
  serviceNames,
  onAppointmentClick,
  onSlotClick,
  todayKey,
}: DayCalendarProps) {
  const hourHeight = useTimeGridHourHeightPx();
  const timezone = useAppSelector(selectCompanyTimezone);
  const todayKeyInternal = useMemo(
    () => todayKey ?? (DateTime.now().setZone(timezone).toISODate() ?? ""),
    [todayKey, timezone],
  );
  const isToday = currentDateKey === todayKeyInternal;

  const dayAppts = useMemo(
    () => appointmentsForDay(appointments, currentDateKey, timezone),
    [appointments, currentDateKey, timezone],
  );

  const hourRange = useMemo(
    () => computeDayHourRange(dayAppts, timezone),
    [dayAppts, timezone],
  );

  const layout = useMemo(
    () =>
      computeDayLayout(
        dayAppts,
        timezone,
        hourRange.startHour * 60,
        hourRange.endHour * 60,
      ),
    [dayAppts, timezone, hourRange],
  );

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let h = hourRange.startHour; h < hourRange.endHour; h++) {
      list.push(h);
    }
    return list;
  }, [hourRange]);

  const layoutNormalized = useMemo(
    () => collapseDenseDayLayout(layout),
    [layout],
  );

  const effectiveHourHeight = useMemo(
    () => resolveDenseTimeGridHourHeightPx(hourHeight, [layout]),
    [hourHeight, layout],
  );

  const gridHeightPx = hours.length * effectiveHourHeight;

  const timeGridLayout = useMemo(
    () =>
      computeTimeGridEventRects(
        layoutNormalized,
        gridHeightPx,
        effectiveHourHeight,
      ),
    [layoutNormalized, gridHeightPx, effectiveHourHeight],
  );

  const nowLineTop = useMemo(() => {
    if (!isToday) return null;
    return computeNowLineTopPx(
      timezone,
      hourRange.startHour,
      hourRange.endHour,
      effectiveHourHeight,
    );
  }, [isToday, timezone, hourRange, effectiveHourHeight]);

  const handleSlotClick = useCallback(
    (hour: number) => {
      onSlotClick(currentDateKey, hour);
    },
    [currentDateKey, onSlotClick],
  );

  return (
    <div className="day-calendar d-flex flex-column">
      <div className="calendar-day-header-row d-flex border-bottom">
        <div className="calendar-time-gutter" aria-hidden="true" />
        <div
          className={`calendar-day-header-slot flex-grow-1 text-center py-2 calendar-day-header ${isToday ? "calendar-day-header-today bg-primary-subtle" : ""}`}
        >
          <div className="fw-semibold">{formatWeekdayDate(currentDateKey, timezone)}</div>
        </div>
      </div>

      <div className="day-calendar-time-body d-flex flex-grow-1 overflow-auto" style={{ position: "relative" }}>
        <div className="calendar-time-gutter">
          {hours.map((h) => (
            <div
              key={h}
              className="text-end pe-2 text-muted small"
              style={{ height: effectiveHourHeight }}
            >
              {String(h).padStart(2, "0")}:00
            </div>
          ))}
        </div>

        {/* Day column */}
        <div
          className={`flex-grow-1 border-start calendar-day-column ${isToday ? "calendar-day-column-today" : ""}`}
          style={{
            position: "relative",
            minHeight: timeGridLayout.contentHeightPx,
            paddingBottom: timeGridLayout.paddingBottomPx,
            boxSizing: "border-box",
          }}
        >
          {/* Hour grid lines */}
          {hours.map((h) => (
            <div
              key={h}
              className="border-bottom day-slot"
              style={{
                height: effectiveHourHeight,
                cursor: isSlotHourInPast(currentDateKey, h, timezone)
                  ? "default"
                  : "pointer",
              }}
              onClick={() => {
                if (!isSlotHourInPast(currentDateKey, h, timezone)) {
                  handleSlotClick(h);
                }
              }}
              role={isSlotHourInPast(currentDateKey, h, timezone) ? undefined : "button"}
              aria-disabled={isSlotHourInPast(currentDateKey, h, timezone) || undefined}
              tabIndex={isSlotHourInPast(currentDateKey, h, timezone) ? -1 : 0}
            />
          ))}

          {nowLineTop != null && <CalendarNowLine topPx={nowLineTop} />}

          {/* Appointment blocks */}
          {layoutNormalized.map((item) => {
            const colWidth = 100 / item.totalColumns;
            const left = item.column * colWidth;
            const rect =
              timeGridLayout.rectsByAppointmentId.get(item.appointment.id) ??
              null;
            if (!rect) {
              return null;
            }
            const { topPx, heightPx } = rect;

            return (
              <div
                key={item.appointment.id}
                className={`position-absolute calendar-time-grid-event-anchor ${timeGridEventAnchorTierClass(heightPx)}`}
                style={{
                  top: topPx,
                  left: `${left}%`,
                  width: `${colWidth}%`,
                  height: heightPx,
                  zIndex: 10,
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onAppointmentClick(
                    item.appointment,
                    e.currentTarget as HTMLElement,
                  );
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onAppointmentClick(
                      item.appointment,
                      e.currentTarget as HTMLElement,
                    );
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`Agendamento ${clientNames.get(item.appointment.clientId) ?? "Cliente"}`}
              >
                <CalendarTimeGridEvent
                  appointment={item.appointment}
                  clientName={
                    clientNames.get(item.appointment.clientId) ?? "Cliente"
                  }
                  serviceName={serviceNames.get(item.appointment.serviceId)}
                  timezone={timezone}
                  heightPx={heightPx}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
