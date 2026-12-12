import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import appointmentsApi from "../api/endpoints/appointments.api";
import { useAppointmentStatusActions } from "./useAppointmentStatusActions";
import type { Appointment } from "../types/appointment";

vi.mock("../api/endpoints/appointments.api", () => ({
  default: {
    confirmAppointment: vi.fn(),
    completeAppointment: vi.fn(),
    cancelAppointment: vi.fn(),
    markAppointmentAsNoShow: vi.fn(),
  },
}));

const appointment: Appointment = {
  id: "a1",
  companyId: "c",
  clientId: "cl",
  serviceId: "s",
  employeeId: "e",
  startAt: "2026-09-10T14:00:00.000Z",
  endAt: "2026-09-10T14:30:00.000Z",
  status: "scheduled",
  notes: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("useAppointmentStatusActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls onSuccess after confirming", async () => {
    const onSuccess = vi.fn().mockResolvedValue(undefined);
    vi.mocked(appointmentsApi.confirmAppointment).mockResolvedValue({
      success: true,
      message: "ok",
      data: { ...appointment, status: "confirmed" },
    });

    const { result } = renderHook(() =>
      useAppointmentStatusActions({ onSuccess }),
    );

    await act(async () => {
      await result.current.handleStatusAction(appointment, "confirm");
    });

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
    });
    expect(result.current.successMessage).toMatch(/confirmado/i);
  });
});