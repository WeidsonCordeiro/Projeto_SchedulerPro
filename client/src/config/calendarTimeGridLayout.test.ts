import { describe, expect, it } from "vitest";
import type { Appointment } from "../types/appointment";
import type { AppointmentLayoutItem } from "./appointmentCalendar";
import {
  collapseDenseDayLayout,
  computeTimeGridEventRects,
  computeTimeGridEventRectsWithHourHeights,
  hourBandTopPx,
  minutesFromStartToGridTopPx,
  resolveDenseTimeGridHourHeightPx,
  TIME_GRID_HOUR_CONTENT_INSET_PX,
  TIME_GRID_MONTH_PARITY_PILL_HEIGHT_PX,
  TIME_GRID_SINGLE_CARD_HOUR_HEIGHT_PX,
  TIME_GRID_MONTH_STACK_GAP_PX,
  resolveMinPillHeightPx,
  resolveTimeGridEventHeightPx,
  resolveTimeGridEventTier,
  resolveTimeGridHourHeightPx,
  resolveWeekHourHeightsPx,
  stackWeekDayLayout,
  weekHourHasDensePack,
  TIME_GRID_HOUR_HEIGHT_DESKTOP_PX,
  TIME_GRID_HOUR_HEIGHT_MOBILE_PX,
  TIME_GRID_MAX_PARALLEL_COLUMNS,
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
  totalColumns = 1,
): AppointmentLayoutItem {
  return {
    appointment: makeAppointment(id),
    column,
    totalColumns,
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

describe("dense time grid day layout (collapse)", () => {
  it("caps parallel columns so cards stay wider than four narrow strips", () => {
    const dense = [
      layoutItem("a", 80, 12, 0, 4),
      layoutItem("b", 80, 12, 1, 4),
      layoutItem("c", 80, 12, 2, 4),
      layoutItem("d", 80, 12, 3, 4),
    ];
    const collapsed = collapseDenseDayLayout(dense);
    expect(collapsed.map((item) => item.totalColumns)).toEqual([2, 2, 2, 2]);
    expect(collapsed.map((item) => item.column)).toEqual([0, 1, 0, 1]);
    expect(collapsed).toHaveLength(4);
    expect(Math.max(...collapsed.map((item) => item.totalColumns))).toBe(
      TIME_GRID_MAX_PARALLEL_COLUMNS,
    );
  });

  it("stretches hour height when a day had four parallel columns", () => {
    const base = TIME_GRID_HOUR_HEIGHT_DESKTOP_PX;
    const fourWide = [
      layoutItem("a", 0, 25, 0, 4),
      layoutItem("b", 0, 25, 1, 4),
      layoutItem("c", 0, 25, 2, 4),
      layoutItem("d", 0, 25, 3, 4),
    ];
    const stretched = resolveDenseTimeGridHourHeightPx(base, [fourWide]);
    expect(stretched).toBeGreaterThan(base);
    expect(stretched).toBe(Math.round(base * (1.7 + 0.12)));
  });
});

describe("week time grid vertical stack", () => {
  const baseHour = TIME_GRID_HOUR_HEIGHT_DESKTOP_PX;
  const startHour = 22;
  const endHour = 23;

  function fourOverlappingAt2230(): AppointmentLayoutItem[] {
    return [
      layoutItem("a", 50, 25, 0, 4),
      layoutItem("b", 50, 25, 1, 4),
      layoutItem("c", 50, 25, 2, 4),
      layoutItem("d", 50, 25, 3, 4),
    ];
  }

  it("stackWeekDayLayout forces a single full-width column", () => {
    const stacked = stackWeekDayLayout(fourOverlappingAt2230());
    expect(stacked.every((item) => item.column === 0)).toBe(true);
    expect(stacked.every((item) => item.totalColumns === 1)).toBe(true);
  });

  it("month-packs dense 22:00 from the top with equal month-sized pills", () => {
    const layout = fourOverlappingAt2230();
    const hourHeightsPx = resolveWeekHourHeightsPx(
      [layout],
      startHour,
      endHour,
      baseHour,
    );
    expect(hourHeightsPx).toHaveLength(1);
    expect(hourHeightsPx[0]).toBeGreaterThan(baseHour);
    expect(hourHeightsPx[0]).toBeLessThan(230);

    const stacked = stackWeekDayLayout(layout);
    const bandTop = hourBandTopPx(0, hourHeightsPx);
    const { rectsByAppointmentId } = computeTimeGridEventRectsWithHourHeights(
      stacked,
      hourHeightsPx,
      startHour,
      endHour,
      baseHour,
    );

    const tops = ["a", "b", "c", "d"].map(
      (id) => rectsByAppointmentId.get(id)!.topPx,
    );
    expect(tops[0] - bandTop).toBeCloseTo(TIME_GRID_HOUR_CONTENT_INSET_PX, 1);
    for (const id of ["a", "b", "c", "d"]) {
      expect(rectsByAppointmentId.get(id)!.heightPx).toBe(
        TIME_GRID_MONTH_PARITY_PILL_HEIGHT_PX,
      );
    }
    for (let i = 1; i < tops.length; i++) {
      expect(tops[i]).toBeGreaterThan(tops[i - 1]);
    }
    const a = rectsByAppointmentId.get("a")!;
    const b = rectsByAppointmentId.get("b")!;
    expect(b.topPx - (a.topPx + a.heightPx)).toBeCloseTo(
      TIME_GRID_MONTH_STACK_GAP_PX,
      1,
    );
    for (const id of ["a", "b", "c", "d"]) {
      expect(rectsByAppointmentId.get(id)!.layoutMode).toBe("monthPack");
    }
    expect(rectsByAppointmentId.get("d")!.isMonthPackLast).toBe(true);
  });

  it("uses the month pill band when only one appointment is in that hour", () => {
    const layout = [layoutItem("solo", 0, 25, 0, 1)];
    const hourHeightsPx = resolveWeekHourHeightsPx(
      [layout],
      startHour,
      endHour,
      baseHour,
    );
    expect(hourHeightsPx).toEqual([TIME_GRID_SINGLE_CARD_HOUR_HEIGHT_PX]);
    expect(hourHeightsPx[0]).toBeLessThan(baseHour);
    expect(weekHourHasDensePack([layout], 0, startHour, endHour)).toBe(false);
  });

  it("keeps a long single appointment at month pill height without expanding the hour", () => {
    const layout = [layoutItem("solo", 0, 200, 0, 1)];
    const hourHeightsPx = resolveWeekHourHeightsPx(
      [layout],
      startHour,
      endHour,
      baseHour,
    );
    expect(hourHeightsPx).toEqual([TIME_GRID_SINGLE_CARD_HOUR_HEIGHT_PX]);

    const { rectsByAppointmentId } = computeTimeGridEventRectsWithHourHeights(
      stackWeekDayLayout(layout),
      hourHeightsPx,
      startHour,
      endHour,
      baseHour,
    );
    const solo = rectsByAppointmentId.get("solo")!;
    expect(solo.heightPx).toBe(TIME_GRID_MONTH_PARITY_PILL_HEIGHT_PX);
    expect(solo.topPx).toBeCloseTo(TIME_GRID_HOUR_CONTENT_INSET_PX, 1);
    expect(solo.layoutMode).toBe("monthPack");
  });

  it("expands a dense hour while other days stay on the shared row height", () => {
    const dense = fourOverlappingAt2230();
    const hourHeightsPx = resolveWeekHourHeightsPx(
      [dense, []],
      startHour,
      endHour,
      baseHour,
    );
    expect(hourHeightsPx[0]).toBeGreaterThan(baseHour);
    expect(weekHourHasDensePack([dense, []], 0, startHour, endHour)).toBe(true);
  });

  it("month-packs 22:30 and 22:45 appointments like the month cell on day 11", () => {
    const endHour = 24;
    const layout = [
      layoutItem("a", 25, 6, 0, 2),
      layoutItem("b", 25, 6, 1, 2),
      layoutItem("c", 37.5, 6, 0, 2),
      layoutItem("d", 37.5, 6, 1, 2),
    ];
    const hourHeightsPx = resolveWeekHourHeightsPx(
      [layout],
      startHour,
      endHour,
      baseHour,
    );
    const hour22BandIndex = 0;
    expect(hourHeightsPx[hour22BandIndex]).toBeLessThan(230);

    const stacked = stackWeekDayLayout(layout);
    const bandTop = hourBandTopPx(hour22BandIndex, hourHeightsPx);
    const { rectsByAppointmentId } = computeTimeGridEventRectsWithHourHeights(
      stacked,
      hourHeightsPx,
      startHour,
      endHour,
      baseHour,
    );
    expect(rectsByAppointmentId.get("a")!.topPx - bandTop).toBeLessThan(10);
    for (const id of ["a", "b", "c", "d"]) {
      expect(rectsByAppointmentId.get(id)!.heightPx).toBe(
        TIME_GRID_MONTH_PARITY_PILL_HEIGHT_PX,
      );
    }
  });

  it("does not rescale 22:30 downward when the hour band is expanded", () => {
    const expanded22 = [280];
    const topAt2230 = minutesFromStartToGridTopPx(30, expanded22, baseHour);
    expect(topAt2230).toBeCloseTo(60, 1);
  });

  it("keeps a four-card stack inside the expanded 22:00 band before the 23:00 line", () => {
    const startHour = 21;
    const endHour = 24;
    const hour22BandIndex = 1;
    const layout = [
      layoutItem("a", 50, 8, 0, 4),
      layoutItem("b", 50, 8, 1, 4),
      layoutItem("c", 58.33, 8, 2, 4),
      layoutItem("d", 58.33, 8, 3, 4),
    ];

    const hourHeightsPx = resolveWeekHourHeightsPx(
      [layout],
      startHour,
      endHour,
      baseHour,
    );
    expect(hourHeightsPx[hour22BandIndex]).toBeGreaterThan(baseHour);

    const stacked = stackWeekDayLayout(layout);
    const { rectsByAppointmentId, paddingBottomPx } =
      computeTimeGridEventRectsWithHourHeights(
        stacked,
        hourHeightsPx,
        startHour,
        endHour,
        baseHour,
      );

    const line23TopPx = hourBandTopPx(hour22BandIndex + 1, hourHeightsPx);
    const maxBottom = Math.max(
      ...["a", "b", "c", "d"].map(
        (id) =>
          rectsByAppointmentId.get(id)!.topPx +
          rectsByAppointmentId.get(id)!.heightPx,
      ),
    );
    expect(maxBottom).toBeLessThanOrEqual(line23TopPx + 0.01);
    expect(paddingBottomPx).toBe(0);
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