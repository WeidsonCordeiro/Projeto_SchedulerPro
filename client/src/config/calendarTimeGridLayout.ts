import { useEffect, useState } from "react";
import type { AppointmentLayoutItem } from "./appointmentCalendar";

export const TIME_GRID_DESKTOP_MEDIA_QUERY = "(min-width: 992px)";
/** Proporção 5:4 vs desktop (120 → 96). */
export const TIME_GRID_HOUR_HEIGHT_MOBILE_PX = 96;
/** 110px/hora (51.8.3) ainda curto; 30 min ≈ 60px @ 120px/hora. */
export const TIME_GRID_HOUR_HEIGHT_DESKTOP_PX = 120;

/** Altura mínima do pill = meia hora (paridade com o mês / cartão 30 min). */
export const TIME_GRID_MIN_PILL_HEIGHT_RATIO = 0.5;

/** Espaço entre cartões após reflow (≈ stack-gap visual). */
export const TIME_GRID_STACK_GAP_PX = 3;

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

export interface TimeGridEventRect {
  topPx: number;
  heightPx: number;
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

export function resolveTimeGridHourHeightPx(matchesDesktop: boolean): number {
  return matchesDesktop
    ? TIME_GRID_HOUR_HEIGHT_DESKTOP_PX
    : TIME_GRID_HOUR_HEIGHT_MOBILE_PX;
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