import type { CalendarViewType } from "./appointmentCalendar";

export const APPOINTMENTS_VIEW_SEARCH_PARAM = "view";
export const APPOINTMENTS_DATE_SEARCH_PARAM = "date";

const VALID_VIEWS: CalendarViewType[] = ["month", "week", "day", "list"];

export function isCalendarViewType(value: string): value is CalendarViewType {
  return (VALID_VIEWS as string[]).includes(value);
}

export interface ParsedAppointmentsDeepLink {
  viewType: CalendarViewType | null;
  dateKey: string | null;
}

export function parseAppointmentsDeepLink(
  search: string,
): ParsedAppointmentsDeepLink {
  const params = new URLSearchParams(
    search.startsWith("?") ? search.slice(1) : search,
  );
  const viewRaw = params.get(APPOINTMENTS_VIEW_SEARCH_PARAM);
  const viewType =
    viewRaw && isCalendarViewType(viewRaw) ? viewRaw : null;
  const dateRaw = params.get(APPOINTMENTS_DATE_SEARCH_PARAM);
  const dateKey =
    dateRaw && /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : null;
  return { viewType, dateKey };
}

export function buildAppointmentsPath(options?: {
  view?: CalendarViewType;
  date?: string;
}): string {
  const params = new URLSearchParams();
  if (options?.view) {
    params.set(APPOINTMENTS_VIEW_SEARCH_PARAM, options.view);
  }
  if (options?.date) {
    params.set(APPOINTMENTS_DATE_SEARCH_PARAM, options.date);
  }
  const query = params.toString();
  return query ? `/appointments?${query}` : "/appointments";
}

export function resolveStaffAppointmentsEntryView(
  role: string | null | undefined,
  deepLink: ParsedAppointmentsDeepLink,
): CalendarViewType {
  if (deepLink.viewType) {
    return deepLink.viewType;
  }
  return role === "EMPLOYEE" ? "day" : "month";
}