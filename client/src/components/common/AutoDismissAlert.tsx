import { useEffect } from "react";
import {
  AUTO_DISMISS_DANGER_MS,
  AUTO_DISMISS_SUCCESS_MS,
  AUTO_DISMISS_WARNING_MS,
} from "../../config/feedbackTiming";

export type AutoDismissAlertVariant = "success" | "danger" | "warning" | "info";

const VARIANT_CLASS: Record<AutoDismissAlertVariant, string> = {
  success: "alert-success",
  danger: "alert-danger",
  warning: "alert-warning",
  info: "alert-info",
};

const DEFAULT_DELAY: Record<AutoDismissAlertVariant, number> = {
  success: AUTO_DISMISS_SUCCESS_MS,
  danger: AUTO_DISMISS_DANGER_MS,
  warning: AUTO_DISMISS_WARNING_MS,
  info: AUTO_DISMISS_WARNING_MS,
};

export interface AutoDismissAlertProps {
  message: string | null | undefined;
  variant?: AutoDismissAlertVariant;
  onDismiss: () => void;
  className?: string;
  /** Sobrescreve o delay por variante. */
  dismissAfterMs?: number;
  /** Por omissão `alert` (sucesso/erro de acção); use `status` para confirmações neutras. */
  role?: "alert" | "status";
  "data-testid"?: string;
}

export default function AutoDismissAlert({
  message,
  variant = "success",
  onDismiss,
  className = "",
  dismissAfterMs,
  role = "alert",
  "data-testid": dataTestId,
}: AutoDismissAlertProps) {
  const delay = dismissAfterMs ?? DEFAULT_DELAY[variant];

  useEffect(() => {
    if (!message) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      onDismiss();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [message, delay, onDismiss]);

  if (!message) {
    return null;
  }

  const classes = [
    "alert",
    VARIANT_CLASS[variant],
    "alert-dismissible",
    "fade",
    "show",
    "d-flex",
    "align-items-center",
    "justify-content-between",
    "gap-2",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={classes} role={role} data-testid={dataTestId}>
      <span className="mb-0">{message}</span>
      <button
        type="button"
        className="btn-close flex-shrink-0"
        aria-label="Fechar mensagem"
        onClick={onDismiss}
      />
    </div>
  );
}