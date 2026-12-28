export type NotificationType =
  | "APPOINTMENT_CREATED"
  | "APPOINTMENT_UPDATED"
  | "APPOINTMENT_CANCELLED"
  | "OPERATION_REQUEST_SUBMITTED"
  | "OPERATION_REQUEST_APPROVED"
  | "OPERATION_REQUEST_REJECTED"
  | "OPERATIONAL_DEACTIVATION_APPLIED"
  | "OPERATIONAL_REACTIVATION_APPLIED"
  | "PAYMENT_SUBMITTED"
  | "PAYMENT_CONFIRMED"
  | "PAYMENT_REJECTED";

export interface Notification {
  id: string;
  companyId: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  readAt: string | null;
  metadata: {
    appointmentId: string | null;
    clientId: string | null;
    serviceId: string | null;
    employeeId: string | null;
  };
  createdAt: string;
  updatedAt: string;
}

export interface UnreadCount {
  unreadCount: number;
}

export interface MarkAllReadResult {
  markedRead: number;
}