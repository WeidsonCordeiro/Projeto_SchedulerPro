import { describe, expect, it } from "vitest";
import type { Appointment } from "../types/appointment";
import type { AppointmentLayoutItem } from "./appointmentCalendar";
import {
  computeTimeGridEventRects,
  resolveMinPillHeightPx,
  resolveTimeGridEventHeightPx,
  resolveTimeGridEventTier,
  resolveTimeGridHourHeightPx,
  TIME_GRID_HOUR_HEIGHT_DESKTOP_PX,
  TIME_GRID_HOUR_HEIGHT_MOBILE_PX,
  TIME_GRID_STACK_GAP_PX,
  timeGridEventDensityClass,
} from "./calendarTimeGridLayout";

function makeAppointment(id: string): Appointment {
  return {
    id,
    companyId: "c1",
    clientId: "cl1",
    serviceId: "s1",
    employeeId: "e1",
    startAt: "2026-12-02T18:00:00.000Z",
    endAt: "2026-12-02T18:15:00.000Z",
    status: "scheduled",
    notes: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function layoutItem(
  id: string,
  topPercent: number,
  heightPercent: number,
  column = 0,
): AppointmentLayoutItem {
  return {
    appointment: makeAppointment(id),
    column,
    totalColumns: 1,
    topPercent,
    heightPercent,
  };
}

describe("calendarTimeGridLayout", () => {
  it("uses mobile hour height below desktop breakpoint", () => {
    expect(resolveTimeGridHourHeightPx(false)).toBe(
      TIME_GRID_HOUR_HEIGHT_MOBILE_PX,
    );
  });

  it("uses taller hour height on desktop", () => {
    expect(resolveTimeGridHourHeightPx(true)).toBe(
      TIME_GRID_HOUR_HEIGHT_DESKTOP_PX,
    );
  });
});

describe("time grid event layout", () => {
  const hourHeight = 120;
  const minPill = resolveMinPillHeightPx(hourHeight);

  it("enforces 30-minute minimum pill height", () => {
    expect(minPill).toBe(60);
    expect(resolveTimeGridEventHeightPx(30, hourHeight)).toBe(60);
    expect(resolveTimeGridEventHeightPx(90, hourHeight)).toBe(90);
  });

  it("picks content tier from pixel height after min pill", () => {
    expect(resolveTimeGridEventTier(60)).toBe("comfortable");
    expect(resolveTimeGridEventTier(80)).toBe("expanded");
  });

  it("maps density class for time grid cards", () => {
    expect(timeGridEventDensityClass(60)).toBe(
      "calendar-week-event--density-comfortable",
    );
  });
});

describe("computeTimeGridEventRects", () => {
  const hourHeight = 120;
  const gridHeight = hourHeight;

  it("places 18:00 (15m) and 18:30 (30m) without overlap on a 1h grid", () => {
    const items = [
      layoutItem("a", 0, 25),
      layoutItem("b", 50, 50),
    ];
    const { rectsByAppointmentId } = computeTimeGridEventRects(
      items,
      gridHeight,
      hourHeight,
      TIME_GRID_STACK_GAP_PX,
    );
    const a = rectsByAppointmentId.get("a")!;
    const b = rectsByAppointmentId.get("b")!;
    expect(a.heightPx).toBe(60);
    expect(b.heightPx).toBe(60);
    expect(a.topPx).toBe(0);
    expect(b.topPx).toBe(60);
    expect(a.topPx + a.heightPx).toBeLessThanOrEqual(b.topPx);
  });

  it("reflows 18:15 when 18:00 pill fills 30 min and expands column", () => {
    const items = [
      layoutItem("a", 0, 25),
      layoutItem("b", 25, 25),
    ];
    const result = computeTimeGridEventRects(
      items,
      gridHeight,
      hourHeight,
      TIME_GRID_STACK_GAP_PX,
    );
    const a = result.rectsByAppointmentId.get("a")!;
    const b = result.rectsByAppointmentId.get("b")!;
    expect(a.heightPx).toBe(60);
    expect(b.topPx).toBeGreaterThanOrEqual(a.topPx + a.heightPx + TIME_GRID_STACK_GAP_PX - 1);
    expect(result.paddingBottomPx).toBeGreaterThan(0);
    expect(result.contentHeightPx).toBeGreaterThan(gridHeight);
  });
});