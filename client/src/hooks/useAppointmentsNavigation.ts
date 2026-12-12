import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import {
  buildMonthGrid,
  isSlotHourInPast,
  navigateDay,
  navigateMonth,
  navigateWeek,
} from "../config/appointmentCalendar";
import type { CalendarViewType } from "../config/appointmentCalendar";
import { formatMonthYear } from "../config/appointmentTime";
import {
  MOBILE_CALENDAR_MEDIA_QUERY,
  useMatchMedia,
} from "./useMatchMedia";

export function formatAppointmentsViewPeriodLabel(
  viewType: CalendarViewType,
  currentDateKey: string,
  timezone: string,
): string {
  const dt = DateTime.fromISO(currentDateKey, { zone: timezone });
  if (!dt.isValid) {
    return "";
  }
  switch (viewType) {
    case "month":
      return formatMonthYear(dt.year, dt.month, timezone);
    case "week": {
      const ws = dt.minus({ days: dt.weekday - 1 });
      const we = ws.plus({ days: 6 });
      const wsShort = ws.toFormat("dd/MM");
      const weShort = we.toFormat("dd/MM");
      return `${wsShort} – ${weShort}`;
    }
    case "day":
      return dt.toFormat("dd/MM/yyyy");
    case "list":
      return "Lista de agendamentos";
    default:
      return "";
  }
}

export function reconcileMonthFocusedDateKey(
  focusedKey: string,
  monthAnchorKey: string,
  todayKey: string,
  timezone: string,
): string {
  const anchor = DateTime.fromISO(monthAnchorKey, { zone: timezone });
  if (!anchor.isValid) {
    return focusedKey;
  }
  const gridDates = new Set(
    buildMonthGrid(anchor.year, anchor.month, timezone).map((cell) => cell.date),
  );
  if (gridDates.has(focusedKey)) {
    return focusedKey;
  }
  if (gridDates.has(todayKey)) {
    return todayKey;
  }
  return anchor.toISODate() ?? focusedKey;
}

export function calendarNavigatePrev(
  viewType: CalendarViewType,
  currentDateKey: string,
  timezone: string,
): string | null {
  switch (viewType) {
    case "month":
      return navigateMonth(currentDateKey, -1, timezone);
    case "week":
      return navigateWeek(currentDateKey, -1, timezone);
    case "day":
    case "list":
      return navigateDay(currentDateKey, -1, timezone);
    default:
      return null;
  }
}

export function calendarNavigateNext(
  viewType: CalendarViewType,
  currentDateKey: string,
  timezone: string,
): string | null {
  switch (viewType) {
    case "month":
      return navigateMonth(currentDateKey, 1, timezone);
    case "week":
      return navigateWeek(currentDateKey, 1, timezone);
    case "day":
    case "list":
      return navigateDay(currentDateKey, 1, timezone);
    default:
      return null;
  }
}

export function calendarNavigateToday(timezone: string): string {
  return DateTime.now().setZone(timezone).toISODate() ?? "";
}

export interface UseAppointmentsNavigationOptions {
  timezone: string;
  onOpenCreate: (
    date?: string,
    time?: string,
    employeeId?: string,
  ) => void;
  initialViewType?: CalendarViewType;
  initialDateKey?: string;
}

export function useAppointmentsNavigation({
  timezone,
  onOpenCreate,
  initialViewType,
  initialDateKey,
}: UseAppointmentsNavigationOptions) {
  const todayKey = useMemo(
    () => DateTime.now().setZone(timezone).toISODate() ?? "",
    [timezone],
  );

  const [viewType, setViewType] = useState<CalendarViewType>(
    () => initialViewType ?? "month",
  );
  const [currentDateKey, setCurrentDateKey] = useState(
    () => initialDateKey ?? todayKey,
  );
  const [monthFocusedDateKey, setMonthFocusedDateKey] = useState(todayKey);
  const isMobileCalendar = useMatchMedia(MOBILE_CALENDAR_MEDIA_QUERY);
  const previousTodayKeyRef = useRef(todayKey);

  useEffect(() => {
    const previousTodayKey = previousTodayKeyRef.current;
    if (currentDateKey === previousTodayKey && todayKey !== previousTodayKey) {
      setCurrentDateKey(todayKey);
    }
    previousTodayKeyRef.current = todayKey;
  }, [todayKey, currentDateKey]);

  useEffect(() => {
    if (viewType !== "month") {
      return;
    }
    setMonthFocusedDateKey((prev) =>
      reconcileMonthFocusedDateKey(prev, currentDateKey, todayKey, timezone),
    );
  }, [viewType, currentDateKey, todayKey, timezone]);

  const handleCalendarDateChange = useCallback(
    (dateKey: string) => {
      setCurrentDateKey(dateKey);
      if (viewType === "month") {
        setMonthFocusedDateKey((prev) =>
          reconcileMonthFocusedDateKey(prev, dateKey, todayKey, timezone),
        );
      }
    },
    [viewType, todayKey, timezone],
  );

  const handleMonthDaySelect = useCallback((dateKey: string) => {
    setMonthFocusedDateKey(dateKey);
  }, []);

  const handleCalendarDayClick = useCallback(
    (dateKey: string) => {
      if (viewType === "month" && isMobileCalendar) {
        handleMonthDaySelect(dateKey);
        return;
      }
      if (dateKey >= todayKey) {
        onOpenCreate(dateKey);
      }
    },
    [viewType, isMobileCalendar, handleMonthDaySelect, todayKey, onOpenCreate],
  );

  const handleCalendarOverflowDayClick = useCallback(
    (dateKey: string) => {
      if (viewType === "month" && isMobileCalendar) {
        handleMonthDaySelect(dateKey);
        return;
      }
      setCurrentDateKey(dateKey);
      setViewType("day");
    },
    [viewType, isMobileCalendar, handleMonthDaySelect],
  );

  const handleCreateForMonthDay = useCallback(
    (dateKey: string) => {
      if (dateKey >= todayKey) {
        onOpenCreate(dateKey);
      }
    },
    [todayKey, onOpenCreate],
  );

  const handleCalendarSlotClick = useCallback(
    (dateKey: string, hour: number) => {
      if (!isSlotHourInPast(dateKey, hour, timezone)) {
        onOpenCreate(dateKey, `${String(hour).padStart(2, "0")}:00`);
      }
    },
    [timezone, onOpenCreate],
  );

  const showCalendar = viewType !== "list";

  const periodLabel = useMemo(
    () => formatAppointmentsViewPeriodLabel(viewType, currentDateKey, timezone),
    [viewType, currentDateKey, timezone],
  );

  const handleToolbarPrev = useCallback(() => {
    const nextKey = calendarNavigatePrev(viewType, currentDateKey, timezone);
    if (nextKey) {
      handleCalendarDateChange(nextKey);
    }
  }, [viewType, currentDateKey, timezone, handleCalendarDateChange]);

  const handleToolbarNext = useCallback(() => {
    const nextKey = calendarNavigateNext(viewType, currentDateKey, timezone);
    if (nextKey) {
      handleCalendarDateChange(nextKey);
    }
  }, [viewType, currentDateKey, timezone, handleCalendarDateChange]);

  const handleToolbarToday = useCallback(() => {
    handleCalendarDateChange(calendarNavigateToday(timezone));
  }, [timezone, handleCalendarDateChange]);

  return {
    viewType,
    setViewType,
    currentDateKey,
    monthFocusedDateKey,
    todayKey,
    isMobileCalendar,
    showCalendar,
    periodLabel,
    handleToolbarPrev,
    handleToolbarNext,
    handleToolbarToday,
    handleCalendarDateChange,
    handleMonthDaySelect,
    handleCalendarDayClick,
    handleCalendarOverflowDayClick,
    handleCreateForMonthDay,
    handleCalendarSlotClick,
  };
}
