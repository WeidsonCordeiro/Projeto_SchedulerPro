import { useEffect, useState } from "react";
import type { AppointmentLayoutItem } from "./appointmentCalendar";

export const TIME_GRID_DESKTOP_MEDIA_QUERY = "(min-width: 992px)";
/** Proporção 5:4 vs desktop (120 → 96). */
export const TIME_GRID_HOUR_HEIGHT_MOBILE_PX = 96;
/** 110px/hora (51.8.3) ainda curto; 30 min ≈ 60px @ 120px/hora. */
export const TIME_GRID_HOUR_HEIGHT_DESKTOP_PX = 120;

/** Acima disto, cartões partilham no máximo duas colunas e empilham no reflow. */
export const TIME_GRID_MAX_PARALLEL_COLUMNS = 2;

/** Factor máximo de esticamento da grelha horária em dias densos. */
export const TIME_GRID_DENSE_HOUR_HEIGHT_CAP = 2.2;

/** Altura mínima do pill = meia hora (paridade com o mês / cartão 30 min). */
export const TIME_GRID_MIN_PILL_HEIGHT_RATIO = 0.5;

/** Espaço entre cartões após reflow (≈ stack-gap visual). */
export const TIME_GRID_STACK_GAP_PX = 3;

/**
 * Altura alvo do pill no MonthCalendar (`AppointmentCalendarItem`): 3 linhas
 * `calendar-event-*` + `--calendar-event-padding-block` (conteúdo, não duração).
 */
export const TIME_GRID_MONTH_PARITY_PILL_HEIGHT_PX = 47;

/** Inset vertical no topo/base do conteúdo dentro da faixa (≈ anchor `stack-gap`). */
export const TIME_GRID_HOUR_CONTENT_INSET_PX = TIME_GRID_STACK_GAP_PX;

/** Gap entre pills dense (espelha `--calendar-event-stack-gap` 0.22rem @ 16px). */
export const TIME_GRID_MONTH_STACK_GAP_PX = 3.5;

/** Abaixo disto: tipografia mínima (≈11 min @ 120px/h, com min-height 18px). */
export const TIME_GRID_TIER_MINIMAL_MAX_PX = 22;

/** Abaixo disto (~22 min @ 120px/h): tipografia compacta (conteúdo igual ao mês). */
export const TIME_GRID_TIER_COMPACT_MAX_PX = 44;

/** Status legível no cartão (≥ ~36 min @ 120px/h). */
export const TIME_GRID_STATUS_TEXT_MIN_PX = 72;

/** Reservado (anchor/telemetria); o pill da grelha usa sempre o estilo comfortable do mês. */
export type TimeGridEventTier = "minimal" | "compact" | "comfortable" | "expanded";

export function resolveMinPillHeightPx(hourHeightPx: number): number {
  return hourHeightPx * TIME_GRID_MIN_PILL_HEIGHT_RATIO;
}

export function resolveTimeGridEventHeightPx(
  rawHeightPx: number,
  hourHeightPx: number,
): number {
  if (rawHeightPx <= 0) {
    return 0;
  }
  return Math.max(rawHeightPx, resolveMinPillHeightPx(hourHeightPx));
}

export function resolveTimeGridEventTier(heightPx: number): TimeGridEventTier {
  if (heightPx < TIME_GRID_TIER_MINIMAL_MAX_PX) {
    return "minimal";
  }
  if (heightPx < TIME_GRID_TIER_COMPACT_MAX_PX) {
    return "compact";
  }
  if (heightPx < TIME_GRID_STATUS_TEXT_MIN_PX) {
    return heightPx < 58 ? "compact" : "comfortable";
  }
  return "expanded";
}

/** Classe no anchor da grelha Semana/Dia (padding e overflow por duração). */
export function timeGridEventAnchorTierClass(heightPx: number): string {
  return `calendar-time-grid-event-anchor--tier-${resolveTimeGridEventTier(heightPx)}`;
}

/** Modificador legado (sem CSS associado); mantido para testes/anchor. */
export function timeGridEventDensityClass(heightPx: number): string {
  return `calendar-week-event--density-${resolveTimeGridEventTier(heightPx)}`;
}

export type TimeGridEventLayoutMode = "temporal" | "monthPack";

export interface TimeGridEventRect {
  topPx: number;
  heightPx: number;
  layoutMode?: TimeGridEventLayoutMode;
  isMonthPackLast?: boolean;
}

export interface TimeGridDayLayoutResult {
  rectsByAppointmentId: Map<string, TimeGridEventRect>;
  contentHeightPx: number;
  paddingBottomPx: number;
}

/**
 * Altura mínima 30 min + reflow por coluna (sem sobrepor cartões).
 */
export function computeTimeGridEventRects(
  items: AppointmentLayoutItem[],
  gridHeightPx: number,
  hourHeightPx: number,
  stackGapPx: number = TIME_GRID_STACK_GAP_PX,
): TimeGridDayLayoutResult {
  const rectsByAppointmentId = new Map<string, TimeGridEventRect>();
  if (items.length === 0) {
    return {
      rectsByAppointmentId,
      contentHeightPx: gridHeightPx,
      paddingBottomPx: 0,
    };
  }

  const byColumn = new Map<number, AppointmentLayoutItem[]>();
  for (const item of items) {
    const columnItems = byColumn.get(item.column) ?? [];
    columnItems.push(item);
    byColumn.set(item.column, columnItems);
  }

  let maxBottom = 0;

  for (const columnItems of byColumn.values()) {
    const sorted = [...columnItems].sort((a, b) => a.topPercent - b.topPercent);
    let previousBottom = 0;

    for (const item of sorted) {
      const timeTopPx = (item.topPercent / 100) * gridHeightPx;
      const rawHeightPx = (item.heightPercent / 100) * gridHeightPx;
      const heightPx = resolveTimeGridEventHeightPx(rawHeightPx, hourHeightPx);

      let topPx = timeTopPx;
      if (previousBottom > 0 && timeTopPx < previousBottom) {
        topPx = previousBottom + stackGapPx;
      }

      rectsByAppointmentId.set(item.appointment.id, { topPx, heightPx });
      previousBottom = topPx + heightPx;
      maxBottom = Math.max(maxBottom, previousBottom);
    }
  }

  const contentHeightPx = Math.max(gridHeightPx, maxBottom + stackGapPx);
  const paddingBottomPx = Math.max(0, contentHeightPx - gridHeightPx);

  return { rectsByAppointmentId, contentHeightPx, paddingBottomPx };
}

export function sumHourHeightsPx(hourHeightsPx: number[]): number {
  return hourHeightsPx.reduce((sum, height) => sum + height, 0);
}

export function hourBandTopPx(
  hourIndex: number,
  hourHeightsPx: number[],
): number {
  let top = 0;
  for (let i = 0; i < hourIndex; i++) {
    top += hourHeightsPx[i] ?? 0;
  }
  return top;
}

/**
 * Minutos desde o início da janela → Y na grelha com faixas expandidas.
 * Dentro da hora corrente usa `baseHourHeightPx` (escala temporal fixa) para
 * não deslocar horários quando a faixa cresce por empilhamento.
 */
export function minutesFromStartToGridTopPx(
  minutesFromWindowStart: number,
  hourHeightsPx: number[],
  baseHourHeightPx: number,
): number {
  let remaining = Math.max(0, minutesFromWindowStart);
  let topPx = 0;
  for (const hourHeight of hourHeightsPx) {
    if (remaining <= 0) {
      break;
    }
    if (remaining >= 60) {
      topPx += hourHeight;
      remaining -= 60;
    } else {
      topPx += (remaining / 60) * baseHourHeightPx;
      remaining = 0;
    }
  }
  return topPx;
}

export function resolveTimeGridEventHeightPxForWeekLayout(
  rawHeightPx: number,
  baseHourHeightPx: number,
  isReflowStacked: boolean,
  useMonthPackHeight: boolean = false,
): number {
  if (useMonthPackHeight || isReflowStacked) {
    return TIME_GRID_MONTH_PARITY_PILL_HEIGHT_PX;
  }
  return resolveTimeGridEventHeightPx(rawHeightPx, baseHourHeightPx);
}

function layoutItemHourIndex(
  item: AppointmentLayoutItem,
  totalWindowMinutes: number,
  hourCount: number,
): number {
  const minutesFromStart = (item.topPercent / 100) * totalWindowMinutes;
  return Math.min(
    hourCount - 1,
    Math.max(0, Math.floor(minutesFromStart / 60)),
  );
}

function groupItemsByHourBand(
  items: AppointmentLayoutItem[],
  totalWindowMinutes: number,
  hourCount: number,
): Map<number, AppointmentLayoutItem[]> {
  const sorted = [...items].sort((a, b) => a.topPercent - b.topPercent);
  const groups = new Map<number, AppointmentLayoutItem[]>();
  for (const item of sorted) {
    const hourIndex = layoutItemHourIndex(item, totalWindowMinutes, hourCount);
    const group = groups.get(hourIndex) ?? [];
    group.push(item);
    groups.set(hourIndex, group);
  }
  return groups;
}

function layoutMonthPackHourBand(
  group: AppointmentLayoutItem[],
  hourIndex: number,
  hourHeightsPx: number[],
  rectsByAppointmentId: Map<string, TimeGridEventRect>,
): number {
  const bandTop = hourBandTopPx(hourIndex, hourHeightsPx);
  let cursor = bandTop + TIME_GRID_HOUR_CONTENT_INSET_PX;
  const pillHeight = TIME_GRID_MONTH_PARITY_PILL_HEIGHT_PX;
  const lastIndex = group.length - 1;

  for (let i = 0; i < group.length; i++) {
    const item = group[i]!;
    rectsByAppointmentId.set(item.appointment.id, {
      topPx: cursor,
      heightPx: pillHeight,
      layoutMode: "monthPack",
      isMonthPackLast: i === lastIndex,
    });
    cursor += pillHeight;
    if (i < lastIndex) {
      cursor += TIME_GRID_MONTH_STACK_GAP_PX;
    }
  }

  return cursor + TIME_GRID_HOUR_CONTENT_INSET_PX;
}

function layoutTemporalWeekEvent(
  item: AppointmentLayoutItem,
  totalWindowMinutes: number,
  hourHeightsPx: number[],
  baseHourHeightPx: number,
  stackGapPx: number,
  previousBottom: number,
): { rect: TimeGridEventRect; bottomPx: number } {
  const minutesFromStart = (item.topPercent / 100) * totalWindowMinutes;
  const durationMinutes = (item.heightPercent / 100) * totalWindowMinutes;

  const timeTopPx = minutesFromStartToGridTopPx(
    minutesFromStart,
    hourHeightsPx,
    baseHourHeightPx,
  );
  const rawHeightPx = (durationMinutes / 60) * baseHourHeightPx;

  let topPx = timeTopPx;
  const isReflowStacked = previousBottom > 0 && timeTopPx < previousBottom;
  if (isReflowStacked) {
    topPx = previousBottom + stackGapPx;
  }
  const heightPx = resolveTimeGridEventHeightPxForWeekLayout(
    rawHeightPx,
    baseHourHeightPx,
    isReflowStacked,
  );

  return {
    rect: { topPx, heightPx, layoutMode: "temporal" },
    bottomPx: topPx + heightPx,
  };
}

export function minutesDurationToHeightPx(
  startMinutesFromWindow: number,
  durationMinutes: number,
  hourHeightsPx: number[],
): number {
  if (durationMinutes <= 0) {
    return 0;
  }
  let remaining = durationMinutes;
  let cursor = startMinutesFromWindow;
  let heightPx = 0;
  const hourCount = hourHeightsPx.length;

  for (let hourIndex = 0; hourIndex < hourCount && remaining > 0; hourIndex++) {
    const hourStart = hourIndex * 60;
    const hourEnd = hourStart + 60;
    if (cursor >= hourEnd) {
      continue;
    }
    const hourHeight = hourHeightsPx[hourIndex];
    const overlapStart = Math.max(cursor, hourStart);
    const overlapEnd = Math.min(cursor + remaining, hourEnd);
    if (overlapEnd > overlapStart) {
      const overlapMinutes = overlapEnd - overlapStart;
      heightPx += (overlapMinutes / 60) * hourHeight;
      remaining -= overlapMinutes;
      cursor = overlapEnd;
    }
  }
  return heightPx;
}

/** Vista Semana: coluna única; sobreposição empilha no reflow vertical. */
export function stackWeekDayLayout(
  items: AppointmentLayoutItem[],
): AppointmentLayoutItem[] {
  if (items.length === 0) {
    return items;
  }
  return items.map((item) => ({
    ...item,
    column: 0,
    totalColumns: 1,
  }));
}

/**
 * Posicionamento na grelha Semana com alturas por faixa horária + empilhamento.
 */
export function computeTimeGridEventRectsWithHourHeights(
  items: AppointmentLayoutItem[],
  hourHeightsPx: number[],
  startHour: number,
  endHour: number,
  baseHourHeightPx: number,
  stackGapPx: number = TIME_GRID_STACK_GAP_PX,
): TimeGridDayLayoutResult {
  const rectsByAppointmentId = new Map<string, TimeGridEventRect>();
  const gridHeightPx = sumHourHeightsPx(hourHeightsPx);
  const totalWindowMinutes = Math.max((endHour - startHour) * 60, 1);

  if (items.length === 0) {
    return {
      rectsByAppointmentId,
      contentHeightPx: gridHeightPx,
      paddingBottomPx: 0,
    };
  }

  const hourCount = hourHeightsPx.length;
  const groupsByHour = groupItemsByHourBand(
    items,
    totalWindowMinutes,
    hourCount,
  );

  let maxBottom = 0;
  let previousBottom = 0;

  const hourIndices = [...groupsByHour.keys()].sort((a, b) => a - b);
  for (const hourIndex of hourIndices) {
    const group = groupsByHour.get(hourIndex)!;

    if (group.length >= 2) {
      const bandBottom = layoutMonthPackHourBand(
        group,
        hourIndex,
        hourHeightsPx,
        rectsByAppointmentId,
      );
      maxBottom = Math.max(maxBottom, bandBottom);
      previousBottom = bandBottom;
      continue;
    }

    const item = group[0]!;
    const { rect, bottomPx } = layoutTemporalWeekEvent(
      item,
      totalWindowMinutes,
      hourHeightsPx,
      baseHourHeightPx,
      stackGapPx,
      previousBottom,
    );
    rectsByAppointmentId.set(item.appointment.id, rect);
    maxBottom = Math.max(maxBottom, bottomPx);
    previousBottom = bottomPx;
  }

  const contentHeightPx = Math.max(gridHeightPx, maxBottom + stackGapPx);
  const paddingBottomPx = Math.max(0, contentHeightPx - gridHeightPx);

  return { rectsByAppointmentId, contentHeightPx, paddingBottomPx };
}

function measureHourRequiredHeightsPx(
  items: AppointmentLayoutItem[],
  rectsByAppointmentId: Map<string, TimeGridEventRect>,
  hourHeightsPx: number[],
  startHour: number,
  endHour: number,
  baseHourHeightPx: number,
  stackGapPx: number = TIME_GRID_STACK_GAP_PX,
): number[] {
  const hourCount = hourHeightsPx.length;
  const totalWindowMinutes = Math.max((endHour - startHour) * 60, 1);
  const required = hourHeightsPx.map(() => baseHourHeightPx);

  for (const item of items) {
    const minutesFromStart = (item.topPercent / 100) * totalWindowMinutes;
    const hourIndex = Math.min(
      hourCount - 1,
      Math.max(0, Math.floor(minutesFromStart / 60)),
    );
    const rect = rectsByAppointmentId.get(item.appointment.id);
    if (!rect) {
      continue;
    }
    const bandTop = hourBandTopPx(hourIndex, hourHeightsPx);
    const rectBottom = rect.topPx + rect.heightPx;
    required[hourIndex] = Math.max(
      required[hourIndex],
      rectBottom - bandTop + stackGapPx,
    );
  }

  return required.map((height) => Math.max(baseHourHeightPx, height));
}

const WEEK_HOUR_HEIGHT_REFINE_ITERATIONS = 12;

/** Algum dia da semana tem 2+ cartões na mesma faixa horária (monthPack). */
export function weekHourHasDensePack(
  layoutPerDay: AppointmentLayoutItem[][],
  hourIndex: number,
  startHour: number,
  endHour: number,
): boolean {
  const hourCount = Math.max(endHour - startHour, 0);
  const totalWindowMinutes = Math.max((endHour - startHour) * 60, 1);
  for (const layout of layoutPerDay) {
    const groups = groupItemsByHourBand(layout, totalWindowMinutes, hourCount);
    if ((groups.get(hourIndex)?.length ?? 0) >= 2) {
      return true;
    }
  }
  return false;
}

function resolveNonDenseHourHeightPx(
  layoutPerDay: AppointmentLayoutItem[][],
  hourIndex: number,
  startHour: number,
  endHour: number,
  baseHourHeightPx: number,
): number {
  const hourCount = Math.max(endHour - startHour, 0);
  const totalWindowMinutes = Math.max((endHour - startHour) * 60, 1);
  const uniformHourHeightsPx = Array.from(
    { length: hourCount },
    () => baseHourHeightPx,
  );
  const stackedPerDay = layoutPerDay.map((layout) => stackWeekDayLayout(layout));
  let required = baseHourHeightPx;

  for (const stacked of stackedPerDay) {
    const groups = groupItemsByHourBand(stacked, totalWindowMinutes, hourCount);
    if ((groups.get(hourIndex)?.length ?? 0) >= 2) {
      continue;
    }
    const { rectsByAppointmentId } = computeTimeGridEventRectsWithHourHeights(
      stacked,
      uniformHourHeightsPx,
      startHour,
      endHour,
      baseHourHeightPx,
    );
    const measured = measureHourRequiredHeightsPx(
      stacked,
      rectsByAppointmentId,
      uniformHourHeightsPx,
      startHour,
      endHour,
      baseHourHeightPx,
    );
    required = Math.max(required, measured[hourIndex] ?? baseHourHeightPx);
  }

  return required;
}

/** Altura de cada faixa horária na semana (máximo entre dias para alinhar a grelha). */
export function resolveWeekHourHeightsPx(
  layoutPerDay: AppointmentLayoutItem[][],
  startHour: number,
  endHour: number,
  baseHourHeightPx: number,
): number[] {
  const hourCount = Math.max(endHour - startHour, 0);
  if (hourCount === 0) {
    return [];
  }

  let hourHeightsPx = Array.from({ length: hourCount }, () => baseHourHeightPx);
  const stackedPerDay = layoutPerDay.map((layout) => stackWeekDayLayout(layout));

  for (let iteration = 0; iteration < WEEK_HOUR_HEIGHT_REFINE_ITERATIONS; iteration++) {
    const nextHeights = [...hourHeightsPx];

    for (const stacked of stackedPerDay) {
      const { rectsByAppointmentId } = computeTimeGridEventRectsWithHourHeights(
        stacked,
        hourHeightsPx,
        startHour,
        endHour,
        baseHourHeightPx,
      );
      const required = measureHourRequiredHeightsPx(
        stacked,
        rectsByAppointmentId,
        hourHeightsPx,
        startHour,
        endHour,
        baseHourHeightPx,
      );
      for (let i = 0; i < hourCount; i++) {
        nextHeights[i] = Math.max(nextHeights[i], required[i]);
      }
    }

    const unchanged = nextHeights.every(
      (height, index) => height === hourHeightsPx[index],
    );
    hourHeightsPx = nextHeights;
    if (unchanged) {
      break;
    }
  }

  for (let h = 0; h < hourCount; h++) {
    if (weekHourHasDensePack(layoutPerDay, h, startHour, endHour)) {
      continue;
    }
    hourHeightsPx[h] = resolveNonDenseHourHeightPx(
      layoutPerDay,
      h,
      startHour,
      endHour,
      baseHourHeightPx,
    );
  }

  return hourHeightsPx;
}

export function resolveTimeGridHourHeightPx(matchesDesktop: boolean): number {
  return matchesDesktop
    ? TIME_GRID_HOUR_HEIGHT_DESKTOP_PX
    : TIME_GRID_HOUR_HEIGHT_MOBILE_PX;
}

/**
 * Reduz colunas paralelas estreitas: no máximo duas; excedente empilha via reflow.
 */
export function collapseDenseDayLayout(
  items: AppointmentLayoutItem[],
  maxParallelColumns: number = TIME_GRID_MAX_PARALLEL_COLUMNS,
): AppointmentLayoutItem[] {
  if (items.length === 0) {
    return items;
  }
  const peakColumns = Math.max(
    ...items.map((item) => item.totalColumns),
    1,
  );
  if (peakColumns <= maxParallelColumns) {
    return items;
  }
  const cappedColumns = Math.min(peakColumns, maxParallelColumns);
  return items.map((item) => ({
    ...item,
    column: item.column % cappedColumns,
    totalColumns: cappedColumns,
  }));
}

/**
 * Aumenta a altura da hora quando a semana/dia tem muitos cartões ou sobreposição.
 */
export function resolveDenseTimeGridHourHeightPx(
  baseHourHeightPx: number,
  layoutPerDay: AppointmentLayoutItem[][],
): number {
  let peakColumns = 1;
  let busiestDayCount = 0;

  for (const day of layoutPerDay) {
    busiestDayCount = Math.max(busiestDayCount, day.length);
    for (const item of day) {
      peakColumns = Math.max(peakColumns, item.totalColumns);
    }
  }

  let factor = 1;
  if (peakColumns > TIME_GRID_MAX_PARALLEL_COLUMNS) {
    factor += (peakColumns - TIME_GRID_MAX_PARALLEL_COLUMNS) * 0.35;
  }
  if (busiestDayCount > 3) {
    factor += (busiestDayCount - 3) * 0.12;
  }

  return Math.round(
    baseHourHeightPx * Math.min(factor, TIME_GRID_DENSE_HOUR_HEIGHT_CAP),
  );
}

function readDesktopMediaMatch(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(TIME_GRID_DESKTOP_MEDIA_QUERY).matches;
}

/** Altura de cada linha horária na grelha Semana/Dia (96 mobile, 120 desktop; 51.8.4). */
export function useTimeGridHourHeightPx(): number {
  const [hourHeight, setHourHeight] = useState(() =>
    resolveTimeGridHourHeightPx(readDesktopMediaMatch()),
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia(TIME_GRID_DESKTOP_MEDIA_QUERY);
    const sync = () => {
      setHourHeight(resolveTimeGridHourHeightPx(media.matches));
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return hourHeight;
}