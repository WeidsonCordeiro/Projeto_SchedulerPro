/**
 * ==========================================================
 * Arquivo: rbac.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Definir quais permissões pertencem a cada função
 * (role) do sistema.
 *
 * ==========================================================
 */

import { Permission } from "./permissions";
import { Role } from "./roles";

export const RolePermissions: Record<Role, Permission[]> = {
  [Role.OWNER]: [
    Permission.USER_CREATE,
    Permission.USER_READ,
    Permission.USER_UPDATE,
    Permission.USER_DELETE,

    Permission.COMPANY_READ,
    Permission.COMPANY_UPDATE,
    Permission.COMPANY_DELETE,
    Permission.COMPANY_ACTIVATE,
    Permission.COMPANY_DEACTIVATE,
    Permission.COMPANY_OPERATION_REQUEST,
    Permission.COMPANY_BILLING_READ,
    Permission.COMPANY_PAYMENT_SUBMIT,
    Permission.COMPANY_SUBSCRIPTION_CANCEL,
    Permission.COMPANY_REENTRY_REQUEST,

    Permission.CLIENT_CREATE,
    Permission.CLIENT_READ,
    Permission.CLIENT_UPDATE,
    Permission.CLIENT_DELETE,

    Permission.SERVICE_CREATE,
    Permission.SERVICE_READ,
    Permission.SERVICE_UPDATE,
    Permission.SERVICE_DELETE,

    Permission.APPOINTMENT_CREATE,
    Permission.APPOINTMENT_READ,
    Permission.APPOINTMENT_UPDATE,
    Permission.APPOINTMENT_DELETE,

    Permission.AVAILABILITY_CREATE,
    Permission.AVAILABILITY_READ,
    Permission.AVAILABILITY_UPDATE,
    Permission.AVAILABILITY_DELETE,
  ],

  [Role.ADMIN]: [
    Permission.USER_CREATE,
    Permission.USER_READ,
    Permission.USER_UPDATE,

    Permission.COMPANY_READ,
    Permission.COMPANY_UPDATE,

    Permission.CLIENT_CREATE,
    Permission.CLIENT_READ,
    Permission.CLIENT_UPDATE,

    Permission.SERVICE_CREATE,
    Permission.SERVICE_READ,
    Permission.SERVICE_UPDATE,

    Permission.APPOINTMENT_CREATE,
    Permission.APPOINTMENT_READ,
    Permission.APPOINTMENT_UPDATE,

    Permission.AVAILABILITY_CREATE,
    Permission.AVAILABILITY_READ,
    Permission.AVAILABILITY_UPDATE,
  ],

  [Role.MANAGER]: [
    Permission.USER_READ,

    Permission.CLIENT_CREATE,
    Permission.CLIENT_READ,
    Permission.CLIENT_UPDATE,

    Permission.SERVICE_READ,

    Permission.APPOINTMENT_CREATE,
    Permission.APPOINTMENT_READ,
    Permission.APPOINTMENT_UPDATE,

    Permission.AVAILABILITY_READ,
    Permission.AVAILABILITY_UPDATE,
  ],

  [Role.EMPLOYEE]: [
    Permission.CLIENT_READ,
    Permission.SERVICE_READ,
    Permission.APPOINTMENT_READ,
    Permission.APPOINTMENT_UPDATE,
    Permission.AVAILABILITY_READ,
  ],

  [Role.CLIENT]: [Permission.APPOINTMENT_READ],
};
