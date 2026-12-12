import { useCallback, useState } from "react";
import appointmentsApi from "../api/endpoints/appointments.api";
import { getApiError, getFriendlyErrorMessage } from "../api/errors";
import {
  APPOINTMENT_ACTION_SUCCESS_MESSAGES,
  type AppointmentStatusAction,
} from "../config/appointmentStatus";
import type { Appointment } from "../types/appointment";

export interface PendingAppointmentStatusAction {
  id: string;
  action: AppointmentStatusAction;
}

export interface UseAppointmentStatusActionsOptions {
  onSuccess?: () => void | Promise<void>;
}

export function useAppointmentStatusActions({
  onSuccess,
}: UseAppointmentStatusActionsOptions = {}) {
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingStatusAction, setPendingStatusAction] =
    useState<PendingAppointmentStatusAction | null>(null);

  const handleStatusAction = useCallback(
    async (appointment: Appointment, action: AppointmentStatusAction) => {
      setActionError(null);
      setPendingStatusAction({ id: appointment.id, action });
      try {
        switch (action) {
          case "confirm":
            await appointmentsApi.confirmAppointment(appointment.id);
            break;
          case "complete":
            await appointmentsApi.completeAppointment(appointment.id);
            break;
          case "cancel":
            await appointmentsApi.cancelAppointment(appointment.id);
            break;
          case "no-show":
            await appointmentsApi.markAppointmentAsNoShow(appointment.id);
            break;
        }
        setSuccessMessage(APPOINTMENT_ACTION_SUCCESS_MESSAGES[action]);
        await onSuccess?.();
      } catch (error) {
        const failure = getApiError(error);
        setActionError(getFriendlyErrorMessage(failure));
      } finally {
        setPendingStatusAction(null);
      }
    },
    [onSuccess],
  );

  return {
    successMessage,
    setSuccessMessage,
    actionError,
    setActionError,
    pendingStatusAction,
    handleStatusAction,
  };
}