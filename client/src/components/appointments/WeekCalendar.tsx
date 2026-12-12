import { useCallback, useMemo } from "react";
import { DateTime } from "luxon";
import {
  getWeekDayKeys,
  appointmentsForDay,
  computeDayLayout,
  computeDayHourRange,
  isSlotHourInPast,
  WEEKDAYS_SHORT,
} from "../../config/appointmentCalendar";
import { computeNowLineTopPxWithHourHeights } from "../../config/calendarNowLine";
import { useAppSelector } from "../../store";
import { selectCompanyTimezone } from "../../store/slices/companySlice";
import {
  computeTimeGridEventRectsWithHourHeights,
  resolveWeekHourHeightsPx,
  stackWeekDayLayout,
  sumHourHeightsPx,
  timeGridEventAnchorTierClass,
  useTimeGridHourHeightPx,
} from "../../config/calendarTimeGridLayout";
import CalendarNowLine from "./CalendarNowLine";
import CalendarTimeGridEvent from "./CalendarTimeGridEvent";
import type { Appointment } from "../../types/appointment";

/**
 * Calendário semanal: eixo de horas + colunas de agendamento lado a lado.
 */
interface WeekCalendarProps {
  currentDateKey: string;
  appointments: Appointment[];
  clientNames: Map<string, string>;
  serviceNames: Map<string, string>;
  onDayClick: (dateKey: string) => void;
  onAppointmentClick: (appointment: Appointment, anchor: HTMLElement) => void;
  onSlotClick: (dateKey: string, hour: number) => void;
  /** Data de hoje no calendário local da empresa ("AAAA-MM-DD"). */
  todayKey?: string;
}

export default function WeekCalendar({
  currentDateKey,
  appointments,
  clientNames,
  serviceNames,
  onDayClick,
  onAppointmentClick,
  onSlotClick,
  todayKey,
}: WeekCalendarProps) {
  const hourHeight = useTimeGridHourHeightPx();
  const timezone = useAppSelector(selectCompanyTimezone);
  const todayKeyInternal = useMemo(
    () => todayKey ?? (DateTime.now().setZone(timezone).toISODate() ?? ""),
    [todayKey, timezone],
  );
  const dayKeys = useMemo(
    () => getWeekDayKeys(currentDateKey, timezone),
    [currentDateKey, timezone],
  );

  const dayAppts = useMemo(
    () => dayKeys.map((k) => appointmentsForDay(appointments, k, timezone)),
    [dayKeys, appointments, timezone],
  );

  const hourRange = useMemo(
    () => computeDayHourRange(appointments, timezone),
    [appointments, timezone],
  );

  const layoutPerDay = useMemo(
    () =>
      dayAppts.map((appts) =>
        computeDayLayout(appts, timezone, hourRange.startHour * 60, hourRange.endHour * 60),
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

  const layoutPerDayNormalized = useMemo(
    () => layoutPerDay.map((layout) => stackWeekDayLayout(layout)),
    [layoutPerDay],
  );

  const hourHeightsPx = useMemo(
    () =>
      resolveWeekHourHeightsPx(
        layoutPerDay,
        hourRange.startHour,
        hourRange.endHour,
        hourHeight,
      ),
    [layoutPerDay, hourRange, hourHeight],
  );

  const gridHeightPx = sumHourHeightsPx(hourHeightsPx);

  const timeGridLayoutPerDay = useMemo(
    () =>
      layoutPerDayNormalized.map((layout) =>
        computeTimeGridEventRectsWithHourHeights(
          layout,
          hourHeightsPx,
          hourRange.startHour,
          hourRange.endHour,
          hourHeight,
        ),
      ),
    [
      layoutPerDayNormalized,
      hourHeightsPx,
      hourRange.startHour,
      hourRange.endHour,
      hourHeight,
    ],
  );

  const todayNowLineTop = useMemo(
    () =>
      computeNowLineTopPxWithHourHeights(
        timezone,
        hourRange.startHour,
        hourHeightsPx,
        hourHeight,
      ),
    [timezone, hourRange.startHour, hourHeightsPx, hourHeight],
  );

  const handleSlotClick = useCallback(
    (dateKey: string, hour: number) => {
      // Horários que já passaram não iniciam a criação; agendamentos do
      // passado na mesma trilha continuam visíveis (clique abre leitura).
      onSlotClick(dateKey, hour);
    },
    [onSlotClick],
  );

  return (
    <div className="week-calendar d-flex flex-column" style={{ position: "relative" }}>
      <div className="week-calendar-time-scroll flex-grow-1">
        <div className="week-calendar-time-grid">
          <div className="week-calendar-day-headers border-bottom">
            <div className="calendar-time-gutter" aria-hidden="true" />
        {dayKeys.map((dk, idx) => {
          const dt = DateTime.fromISO(dk, { zone: timezone });
          const isToday = dk === todayKeyInternal;
          return (
            <div
              key={dk}
              className={`text-center py-2 border-start calendar-week-day-header ${isToday ? "calendar-week-day-header-today bg-primary-subtle fw-bold" : ""}`}
              style={{ cursor: "pointer" }}
              onClick={() => onDayClick(dk)}
            >
              <div className="small text-muted">{WEEKDAYS_SHORT[idx]}</div>
              <div className={`small ${isToday ? "badge bg-primary rounded-circle" : ""}`}>
                {dt.day}
              </div>
            </div>
          );
        })}
          </div>

          <div className="week-calendar-time-body">
            <div className="calendar-time-gutter">
          {hours.map((h, hourIdx) => (
            <div
              key={h}
              className="text-end pe-2 text-muted small"
              style={{ height: hourHeightsPx[hourIdx] }}
            >
              {String(h).padStart(2, "0")}:00
            </div>
          ))}
        </div>

            {dayKeys.map((dk, dayIdx) => {
          const layout = layoutPerDayNormalized[dayIdx];
          const timeGridLayout = timeGridLayoutPerDay[dayIdx];
          const isToday = dk === todayKeyInternal;
          const nowLineTop = isToday ? todayNowLineTop : null;

          return (
            <div
              key={dk}
              className={`border-start calendar-week-day-column ${isToday ? "calendar-week-day-column-today" : ""}`}
              style={{
                position: "relative",
                minHeight: timeGridLayout.contentHeightPx,
                paddingBottom: timeGridLayout.paddingBottomPx,
                boxSizing: "border-box",
              }}
            >
              {/* Hour grid lines */}
              {hours.map((h, hourIdx) => (
                <div
                  key={h}
                  className="border-bottom week-slot"
                  style={{
                    height: hourHeightsPx[hourIdx],
                    cursor: isSlotHourInPast(dk, h, timezone)
                      ? "default"
                      : "pointer",
                  }}
                  onClick={() => {
                    if (!isSlotHourInPast(dk, h, timezone)) {
                      handleSlotClick(dk, h);
                    }
                  }}
                  role={isSlotHourInPast(dk, h, timezone) ? undefined : "button"}
                  aria-disabled={isSlotHourInPast(dk, h, timezone) || undefined}
                  tabIndex={isSlotHourInPast(dk, h, timezone) ? -1 : 0}
                />
              ))}

              {nowLineTop != null && <CalendarNowLine topPx={nowLineTop} />}

              {/* Appointment blocks */}
              {layout.map((item) => {
                const rect =
                  timeGridLayout.rectsByAppointmentId.get(item.appointment.id) ??
                  null;
                if (!rect) {
                  return null;
                }
                const { topPx, heightPx, layoutMode, isMonthPackLast } = rect;
                const monthPackClass =
                  layoutMode === "monthPack"
                    ? ` calendar-time-grid-event-anchor--month-pack${isMonthPackLast ? " calendar-time-grid-event-anchor--month-pack-last" : ""}`
                    : "";

                return (
                  <div
                    key={item.appointment.id}
                    className={`position-absolute calendar-time-grid-event-anchor ${timeGridEventAnchorTierClass(heightPx)}${monthPackClass}`}
                    style={{
                      top: topPx,
                      left: 0,
                      width: "100%",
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
          );
        })}
          </div>
        </div>
      </div>
    </div>
  );
}
