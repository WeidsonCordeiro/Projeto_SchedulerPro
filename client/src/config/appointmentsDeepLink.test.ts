import { describe, expect, it } from "vitest";
import {
  buildAppointmentsPath,
  parseAppointmentsDeepLink,
  resolveStaffAppointmentsEntryView,
} from "./appointmentsDeepLink";

describe("appointmentsDeepLink", () => {
  it("builds path with view and date", () => {
    expect(
      buildAppointmentsPath({ view: "day", date: "2026-12-11" }),
    ).toBe("/appointments?view=day&date=2026-12-11");
  });

  it("parses valid search params", () => {
    expect(parseAppointmentsDeepLink("?view=day&date=2026-12-11")).toEqual({
      viewType: "day",
      dateKey: "2026-12-11",
    });
  });

  it("ignores invalid view and date", () => {
    expect(parseAppointmentsDeepLink("?view=foo&date=bad")).toEqual({
      viewType: null,
      dateKey: null,
    });
  });

  it("defaults EMPLOYEE to day view without query", () => {
    expect(resolveStaffAppointmentsEntryView("EMPLOYEE", { viewType: null, dateKey: null })).toBe(
      "day",
    );
    expect(resolveStaffAppointmentsEntryView("MANAGER", { viewType: null, dateKey: null })).toBe(
      "month",
    );
  });
});