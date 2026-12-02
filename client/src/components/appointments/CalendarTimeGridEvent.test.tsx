import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import CalendarTimeGridEvent, {
  shouldShowTimeGridStatusText,
} from "./CalendarTimeGridEvent";
import type { Appointment } from "../../types/appointment";

function makeAppointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: "appt1",
    companyId: "company1",
    clientId: "client1",
    serviceId: "service1",
    employeeId: "employee1",
    startAt: "2026-09-10T09:00:00.000Z",
    endAt: "2026-09-10T09:30:00.000Z",
    status: "scheduled",
    notes: null,
    createdAt: "2026-09-01T00:00:00.000Z",
    updatedAt: "2026-09-01T00:00:00.000Z",
    ...overrides,
  };
}

const baseProps = {
  appointment: makeAppointment(),
  clientName: "Maria Silva",
  serviceName: "Corte de cabelo",
  timezone: "Europe/Lisbon",
};

describe("shouldShowTimeGridStatusText", () => {
  it("is always false on the time grid (month parity)", () => {
    expect(shouldShowTimeGridStatusText(30)).toBe(false);
    expect(shouldShowTimeGridStatusText(90)).toBe(false);
  });
});

describe("CalendarTimeGridEvent", () => {
  it("uses month comfortable surface for 15 min (≈30px)", () => {
    const { container } = render(
      <CalendarTimeGridEvent {...baseProps} heightPx={30} />,
    );
    const block = container.querySelector(".calendar-week-event");
    expect(block).toHaveClass("calendar-week-event--comfortable");
    expect(block).toHaveClass("calendar-week-event--time-grid");
    expect(block).not.toHaveClass("calendar-week-event--density-compact");
  });

  it("shows time, client and service for all heights", () => {
    render(<CalendarTimeGridEvent {...baseProps} heightPx={30} />);
    expect(screen.getByText(/10:00/)).toBeInTheDocument();
    expect(screen.getByText("Maria Silva")).toBeInTheDocument();
    expect(screen.getByText("Corte de cabelo")).toBeInTheDocument();
    expect(screen.getByText("Agendado", { selector: ".visually-hidden" })).toBeInTheDocument();
  });

  it("does not show status text on tall blocks", () => {
    const { container } = render(
      <CalendarTimeGridEvent {...baseProps} heightPx={80} />,
    );
    expect(screen.queryByText("Agendado", { selector: ".calendar-event-status" })).toBeNull();
    expect(
      container.querySelector(".calendar-week-event--density-expanded-with-status"),
    ).toBeNull();
  });

  it("applies service background without status stripe classes", () => {
    const { container } = render(
      <CalendarTimeGridEvent {...baseProps} heightPx={24} />,
    );
    const block = container.querySelector(".calendar-week-event");
    expect(block).not.toHaveClass("calendar-status-stripe--scheduled");
    expect((block as HTMLElement).style.backgroundColor).not.toBe("");
    expect(block).not.toHaveClass("status-scheduled");
  });

  it("applies muted style for terminal statuses", () => {
    const { container } = render(
      <CalendarTimeGridEvent
        {...baseProps}
        appointment={makeAppointment({ status: "cancelled" })}
        heightPx={24}
      />,
    );
    expect(container.querySelector(".calendar-week-event")).toHaveClass(
      "calendar-event--muted",
    );
  });

  it("exposes full details in title and aria-label for long names", () => {
    const longClient = "Cliente com nome muito longo para truncar na grelha";
    const { container } = render(
      <CalendarTimeGridEvent
        {...baseProps}
        clientName={longClient}
        heightPx={62}
      />,
    );
    const block = container.querySelector(".calendar-week-event");
    expect(block?.getAttribute("title")).toContain(longClient);
    expect(block?.getAttribute("aria-label")).toContain(longClient);
    expect(screen.getByText(longClient)).toHaveClass("text-truncate");
  });
});