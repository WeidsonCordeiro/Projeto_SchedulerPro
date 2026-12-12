import DayCalendar from "./DayCalendar";
import DayMobileAgenda from "./DayMobileAgenda";
import type { Appointment } from "../../types/appointment";
import type { AppointmentStatusAction } from "../../config/appointmentStatus";
import type { PendingAppointmentStatusAction } from "../../hooks/useAppointmentStatusActions";

export interface DayViewProps {
  currentDateKey: string;
  appointments: Appointment[];
  clientNames: Map<string, string>;
  serviceNames: Map<string, string>;
  todayKey?: string;
  isMobileViewport: boolean;
  preferOperationalAgenda?: boolean;
  canCreate?: boolean;
  onSlotClick: (dateKey: string, hour: number) => void;
  onAppointmentClick: (appointment: Appointment) => void;
  canStatus?: boolean;
  pendingStatusAction?: PendingAppointmentStatusAction | null;
  onStatusAction?: (
    appointment: Appointment,
    action: AppointmentStatusAction,
  ) => void;
  uiNowISO?: string;
  nextHighlightAppointmentId?: string | null;
}

export default function DayView({
  currentDateKey,
  appointments,
  clientNames,
  serviceNames,
  todayKey,
  isMobileViewport,
  preferOperationalAgenda = false,
  canCreate = false,
  onSlotClick,
  onAppointmentClick,
  canStatus = false,
  pendingStatusAction = null,
  onStatusAction,
  uiNowISO,
  nextHighlightAppointmentId = null,
}: DayViewProps) {
  if (isMobileViewport || preferOperationalAgenda) {
    return (
      <div data-testid="calendar-view-day">
        <DayMobileAgenda
          currentDateKey={currentDateKey}
          appointments={appointments}
          clientNames={clientNames}
          serviceNames={serviceNames}
          todayKey={todayKey ?? ""}
          canCreate={canCreate}
          onAppointmentClick={onAppointmentClick}
          onSlotClick={onSlotClick}
          canStatus={canStatus}
          pendingStatusAction={pendingStatusAction}
          onStatusAction={onStatusAction}
          uiNowISO={uiNowISO}
          nextHighlightAppointmentId={nextHighlightAppointmentId}
        />
      </div>
    );
  }

  return (
    <div data-testid="calendar-view-day">
      <DayCalendar
        currentDateKey={currentDateKey}
        appointments={appointments}
        clientNames={clientNames}
        serviceNames={serviceNames}
        todayKey={todayKey}
        onSlotClick={onSlotClick}
        onAppointmentClick={onAppointmentClick}
      />
    </div>
  );
}