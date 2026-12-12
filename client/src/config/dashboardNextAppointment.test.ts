import { describe, expect, it } from "vitest";
import { findNextOperationalAppointmentId } from "./dashboardNextAppointment";
import type { Appointment } from "../types/appointment";

function apt(
  id: string,
  startAt: string,
  status: Appointment["status"],
): Appointment {
  return {
    id,
    startAt,
    endAt: startAt,
    status,
    clientId: "c",
    serviceId: "s",
    employeeId: "e",
    companyId: "co",
    notes: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("findNextOperationalAppointmentId", () => {
  it("returns first scheduled or confirmed with startAt in the future", () => {
    const now = "2026-12-11T14:00:00.000Z";
    const list = [
      apt("past", "2026-12-11T10:00:00.000Z", "completed"),
      apt("a", "2026-12-11T13:00:00.000Z", "confirmed"),
      apt("b", "2026-12-11T15:00:00.000Z", "scheduled"),
    ];
    expect(findNextOperationalAppointmentId(list, now)).toBe("b");
  });

  it("returns null when no upcoming operational slots", () => {
    const now = "2026-12-11T18:00:00.000Z";
    const list = [apt("a", "2026-12-11T15:00:00.000Z", "confirmed")];
    expect(findNextOperationalAppointmentId(list, now)).toBeNull();
  });
});