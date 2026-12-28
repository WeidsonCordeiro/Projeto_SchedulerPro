import { DateTime } from "luxon";
import {
  addCivilDays,
  addCivilMonths,
} from "../../../utils/civil-time";
import { GRACE_CALENDAR_DAYS } from "../../../constants/platform";

export interface BillingPeriod {
  periodStart: Date;
  periodEnd: Date;
  anchorDay: number;
  anchorAt: Date;
  graceEndsAt: Date;
}

class BillingPeriodService {
  public civilDay(instant: Date, timezone: string): number {
    return DateTime.fromJSDate(instant, { zone: timezone }).day;
  }

  public addMonth(
    periodStart: Date,
    timezone: string,
    anchorDay: number,
  ): Date {
    return addCivilMonths(periodStart, 1, timezone, anchorDay);
  }

  public graceEndsAt(dueAt: Date, timezone: string): Date {
    return addCivilDays(dueAt, GRACE_CALENDAR_DAYS, timezone);
  }

  public buildPeriod(
    periodStart: Date,
    timezone: string,
    anchorDay: number,
  ): BillingPeriod {
    const periodEnd = this.addMonth(periodStart, timezone, anchorDay);
    return {
      periodStart,
      periodEnd,
      anchorDay,
      anchorAt: periodStart,
      graceEndsAt: this.graceEndsAt(periodEnd, timezone),
    };
  }

  public resolveFirstPaidPeriod(input: {
    confirmedAt: Date;
    trialEndsAt: Date | null;
    timezone: string;
  }): BillingPeriod {
    const trialEndsAt = input.trialEndsAt;
    if (trialEndsAt && input.confirmedAt.getTime() < trialEndsAt.getTime()) {
      const anchorDay = this.civilDay(trialEndsAt, input.timezone);
      return this.buildPeriod(trialEndsAt, input.timezone, anchorDay);
    }

    if (trialEndsAt) {
      const graceEndsAt = this.graceEndsAt(trialEndsAt, input.timezone);
      if (input.confirmedAt.getTime() < graceEndsAt.getTime()) {
        const anchorDay = this.civilDay(trialEndsAt, input.timezone);
        return this.buildPeriod(trialEndsAt, input.timezone, anchorDay);
      }
    }

    const anchorDay = this.civilDay(input.confirmedAt, input.timezone);
    return this.buildPeriod(input.confirmedAt, input.timezone, anchorDay);
  }

  public resolveRenewalPeriod(input: {
    confirmedAt: Date;
    currentPeriodEnd: Date;
    timezone: string;
    anchorDay: number;
  }): BillingPeriod {
    if (input.confirmedAt.getTime() < input.currentPeriodEnd.getTime()) {
      return this.buildPeriod(
        input.currentPeriodEnd,
        input.timezone,
        input.anchorDay,
      );
    }

    const graceEndsAt = this.graceEndsAt(
      input.currentPeriodEnd,
      input.timezone,
    );
    if (input.confirmedAt.getTime() < graceEndsAt.getTime()) {
      return this.buildPeriod(
        input.currentPeriodEnd,
        input.timezone,
        input.anchorDay,
      );
    }

    const anchorDay = this.civilDay(input.confirmedAt, input.timezone);
    return this.buildPeriod(input.confirmedAt, input.timezone, anchorDay);
  }

  public periodsOverlap(
    left: { periodStart: Date; periodEnd: Date },
    right: { periodStart: Date; periodEnd: Date },
  ): boolean {
    return (
      left.periodStart.getTime() < right.periodEnd.getTime() &&
      right.periodStart.getTime() < left.periodEnd.getTime()
    );
  }
}

export default new BillingPeriodService();
