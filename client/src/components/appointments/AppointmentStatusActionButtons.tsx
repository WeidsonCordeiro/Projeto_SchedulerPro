import {
  APPOINTMENT_ACTION_LABELS,
  APPOINTMENT_CONFIRM_GUARD_MESSAGE,
  getAppointmentStatusActions,
  type AppointmentStatusAction,
} from "../../config/appointmentStatus";
import type { Appointment } from "../../types/appointment";

export interface AppointmentStatusActionButtonsProps {
  appointment: Appointment;
  canStatus: boolean;
  pendingAction: AppointmentStatusAction | null;
  uiNowISO?: string;
  onStatusAction: (
    appointment: Appointment,
    action: AppointmentStatusAction,
  ) => void;
  /** `sm` na lista; omitir ou `touch` no painel / agenda do dia. */
  size?: "sm" | "touch";
  className?: string;
}

export default function AppointmentStatusActionButtons({
  appointment,
  canStatus,
  pendingAction,
  uiNowISO,
  onStatusAction,
  size = "sm",
  className,
}: AppointmentStatusActionButtonsProps) {
  if (!canStatus) {
    return null;
  }

  const statusActions = getAppointmentStatusActions(
    appointment.status,
    appointment.startAt,
    uiNowISO,
  );
  const confirmBlocked =
    appointment.status === "scheduled" &&
    statusActions.length > 0 &&
    !statusActions.includes("confirm");

  if (statusActions.length === 0 && !confirmBlocked) {
    return null;
  }

  const btnClass =
    size === "touch" ? "btn btn-outline-secondary" : "btn btn-sm btn-outline-secondary";

  const rootClass = ["appointment-status-actions", className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={rootClass}>
      {statusActions.map((action) => (
        <button
          key={action}
          type="button"
          className={btnClass}
          onClick={() => onStatusAction(appointment, action)}
          disabled={pendingAction !== null}
        >
          {pendingAction === action
            ? "Aguarde..."
            : APPOINTMENT_ACTION_LABELS[action]}
        </button>
      ))}
      {confirmBlocked && (
        <p className="form-text mb-0 mt-1">{APPOINTMENT_CONFIRM_GUARD_MESSAGE}</p>
      )}
    </div>
  );
}