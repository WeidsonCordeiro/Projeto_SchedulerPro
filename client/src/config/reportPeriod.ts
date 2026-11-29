import { DateTime } from "luxon";

import { isValidIanaTimezone } from "./timezones";

export type ReportPeriodKey = "today" | "week" | "month" | "custom";

export const REPORT_PERIOD_LABELS: Record<ReportPeriodKey, string> = {
  today: "Hoje",
  week: "Esta semana",
  month: "Este mês",
  custom: "Personalizado",
};

/** Rótulos curtos no grupo segmentado (mobile — alinhado à agenda: Mês, Semana…). */
export const REPORT_PERIOD_SEGMENT_LABELS: Record<ReportPeriodKey, string> = {
  today: "Hoje",
  week: "Semana",
  month: "Mês",
  custom: "Outro",
};

export interface ReportRangeISO {
  startAt: string;
  endAt: string;
}

const LUXON_UNIT: Record<ReportPeriodKey, "day" | "week" | "month"> = {
  today: "day",
  week: "week",
  month: "month",
  custom: "day",
};

/**
 * Calcula a janela [startAt, endAt) em UTC para um período de relatório,
 * no timezone da empresa.
 *
 * O backend considera um agendamento se startAt está no intervalo
 * [start, end). Por isso o fim é sempre a meia-noite do dia seguinte
 * (ou o próximo período), nunca inclusivo.
 *
 * Períodos pré-definidos:
 * • today  → do início do dia de hoje até a meia-noite seguinte;
 * • week   → da segunda-feira da semana atual até a segunda-feira seguinte;
 * • month  → do primeiro dia do mês atual até o primeiro dia do mês seguinte;
 * • custom → de customStartDate (yyyy-MM-dd) até customEndDate + 1 dia,
 *            ambas interpretadas no timezone da empresa.
 */
export function buildReportRange(
  period: ReportPeriodKey,
  timezone: string,
  customStartDate?: string,
  customEndDate?: string,
  now: Date = new Date(),
): ReportRangeISO | null {
  const base = DateTime.fromJSDate(now, { zone: timezone });

  if (period === "custom") {
    if (!customStartDate || !customEndDate) {
      return null;
    }
    const start = DateTime.fromISO(customStartDate, { zone: timezone }).startOf(
      "day",
    );
    const end = DateTime.fromISO(customEndDate, { zone: timezone })
      .startOf("day")
      .plus({ days: 1 });
    if (!start.isValid || !end.isValid || start >= end) {
      return null;
    }
    return { startAt: toIsoUtc(start), endAt: toIsoUtc(end) };
  }

  const start = base.startOf(LUXON_UNIT[period]);
  const end =
    period === "today"
      ? start.plus({ days: 1 })
      : period === "month"
        ? start.plus({ months: 1 })
        : start.plus({ weeks: 1 });

  return { startAt: toIsoUtc(start), endAt: toIsoUtc(end) };
}

function toIsoUtc(value: DateTime): string {
  return value.toUTC().toISO() ?? "";
}

/**
 * Formata a data (yyyy-MM-dd) para DD/MM/AAAA no timezone da empresa.
 * Usada para exibir períodos personalizados.
 */
export function formatReportDate(dateText: string, timezone: string): string {
  const date = DateTime.fromISO(dateText, { zone: timezone });
  if (!date.isValid) {
    return dateText;
  }
  return date.toFormat("dd/MM/yyyy");
}

function capitalizePortuguese(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("pt") + text.slice(1) : text;
}

/**
 * Rótulo do dia civil do resumo do Dashboard, alinhado a buildReportRange("today", …).
 */
export function formatDashboardSummaryDay(
  timezone: string,
  now: Date = new Date(),
): string | null {
  if (!isValidIanaTimezone(timezone)) {
    return null;
  }
  const range = buildReportRange("today", timezone, undefined, undefined, now);
  if (!range) {
    return null;
  }
  const day = DateTime.fromISO(range.startAt, { zone: "utc" }).setZone(timezone);
  if (!day.isValid) {
    return null;
  }
  return capitalizePortuguese(
    day.setLocale("pt").toFormat("cccc, d 'de' LLLL 'de' yyyy"),
  );
}