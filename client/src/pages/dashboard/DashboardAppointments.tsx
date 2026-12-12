import { useState } from "react";
import AppointmentStatusActionButtons from "../../components/appointments/AppointmentStatusActionButtons";
import EmptyState from "../../components/common/EmptyState";
import type { Appointment } from "../../types/appointment";
import {
  APPOINTMENT_STATUS_BADGE_CLASS,
  APPOINTMENT_STATUS_LABELS,
  type AppointmentStatusAction,
} from "../../config/appointmentStatus";
import type { PendingAppointmentStatusAction } from "../../hooks/useAppointmentStatusActions";
import {
  formatAppointmentTime,
  formatAppointmentDate,
} from "../../config/appointmentTime";

interface Props {
  appointments: Appointment[];
  clientNames: Map<string, string>;
  serviceNames: Map<string, string>;
  employeeNames: Map<string, string>;
  timezone?: string;
  title: string;
  emptyMessage: string;
  listTestIdBase: string;
  showEmployeeColumn?: boolean;
  enableStatusActions?: boolean;
  canStatus?: boolean;
  nextHighlightAppointmentId?: string | null;
  pendingStatusAction?: PendingAppointmentStatusAction | null;
  onStatusAction?: (
    appointment: Appointment,
    action: AppointmentStatusAction,
  ) => void;
  uiNowISO?: string;
}

function nameFor(map: Map<string, string>, id: string): string {
  return map.get(id) ?? "—";
}

interface AppointmentDisplay {
  appointment: Appointment;
  id: string;
  dateLabel: string;
  timeLabel: string;
  clientLabel: string;
  serviceLabel: string;
  employeeLabel: string;
  statusLabel: string;
  statusBadgeClass: string;
}

function buildAppointmentDisplay(
  apt: Appointment,
  clientNames: Map<string, string>,
  serviceNames: Map<string, string>,
  employeeNames: Map<string, string>,
  timezone?: string,
): AppointmentDisplay {
  return {
    appointment: apt,
    id: apt.id,
    dateLabel: formatAppointmentDate(apt.startAt, timezone),
    timeLabel: formatAppointmentTime(apt.startAt, timezone),
    clientLabel: nameFor(clientNames, apt.clientId),
    serviceLabel: nameFor(serviceNames, apt.serviceId),
    employeeLabel: nameFor(employeeNames, apt.employeeId),
    statusLabel: APPOINTMENT_STATUS_LABELS[apt.status],
    statusBadgeClass: APPOINTMENT_STATUS_BADGE_CLASS[apt.status],
  };
}

interface AppointmentTableProps {
  rows: AppointmentDisplay[];
  showEmployeeColumn: boolean;
  showActionsColumn: boolean;
  nextHighlightAppointmentId?: string | null;
  canStatus: boolean;
  pendingStatusAction: PendingAppointmentStatusAction | null;
  onStatusAction?: (
    appointment: Appointment,
    action: AppointmentStatusAction,
  ) => void;
  uiNowISO?: string;
}

function AppointmentTable({
  rows,
  showEmployeeColumn,
  showActionsColumn,
  nextHighlightAppointmentId,
  canStatus,
  pendingStatusAction,
  onStatusAction,
  uiNowISO,
}: AppointmentTableProps) {
  return (
    <div className="table-responsive">
      <table className="table table-hover align-middle mb-0 dashboard-table">
        {showActionsColumn && (
          <colgroup>
            <col />
            <col />
            <col />
            <col />
            {showEmployeeColumn && <col />}
            <col />
            <col className="dashboard-agenda-actions-col" />
          </colgroup>
        )}
        <thead className="table-light">
          <tr>
            <th scope="col">Dia</th>
            <th scope="col">Horário</th>
            <th scope="col">Cliente</th>
            <th scope="col">Serviço</th>
            {showEmployeeColumn && <th scope="col">Profissional</th>}
            <th scope="col">Status</th>
            {showActionsColumn && (
              <th scope="col" className="dashboard-agenda-actions-cell">
                Ações
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isNext = row.id === nextHighlightAppointmentId;
            const pending =
              pendingStatusAction?.id === row.id
                ? pendingStatusAction.action
                : null;

            return (
              <tr
                key={row.id}
                className={isNext ? "dashboard-agenda-row--next" : undefined}
                data-testid={
                  isNext ? "dashboard-next-appointment-row" : undefined
                }
              >
                <td className="text-nowrap">{row.dateLabel}</td>
                <td className="text-nowrap">
                  {row.timeLabel}
                  {isNext && (
                    <span className="badge text-bg-warning ms-1 dashboard-next-badge">
                      Próximo
                    </span>
                  )}
                </td>
                <td>{row.clientLabel}</td>
                <td>{row.serviceLabel}</td>
                {showEmployeeColumn && <td>{row.employeeLabel}</td>}
                <td>
                  <span
                    className={`badge status-badge-80 ${row.statusBadgeClass}`}
                  >
                    {row.statusLabel}
                  </span>
                </td>
                {showActionsColumn && (
                  <td className="dashboard-agenda-actions-cell">
                    <AppointmentStatusActionButtons
                      appointment={row.appointment}
                      canStatus={canStatus}
                      pendingAction={pending}
                      uiNowISO={uiNowISO}
                      size="touch"
                      className="table-actions dashboard-agenda-table-actions"
                      onStatusAction={(appointment, action) =>
                        onStatusAction?.(appointment, action)
                      }
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

interface AppointmentMobileListProps {
  rows: AppointmentDisplay[];
  listTestIdBase: string;
  showEmployeeInPanel: boolean;
  showStatusActions: boolean;
  nextHighlightAppointmentId?: string | null;
  canStatus: boolean;
  pendingStatusAction: PendingAppointmentStatusAction | null;
  onStatusAction?: (
    appointment: Appointment,
    action: AppointmentStatusAction,
  ) => void;
  uiNowISO?: string;
}

function AppointmentMobileList({
  rows,
  listTestIdBase,
  showEmployeeInPanel,
  showStatusActions,
  nextHighlightAppointmentId,
  canStatus,
  pendingStatusAction,
  onStatusAction,
  uiNowISO,
}: AppointmentMobileListProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleRow = (id: string) => {
    setExpandedId((current) => (current === id ? null : id));
  };

  return (
    <div
      className="dashboard-appointment-mobile-list"
      data-testid={`${listTestIdBase}-mobile-scroll`}
    >
      {rows.map((row) => {
        const isExpanded = expandedId === row.id;
        const panelId = `${listTestIdBase}-panel-${row.id}`;
        const isNext = row.id === nextHighlightAppointmentId;
        const pending =
          pendingStatusAction?.id === row.id
            ? pendingStatusAction.action
            : null;

        return (
          <div
            key={row.id}
            className={`dashboard-appointment-mobile-item${isNext ? " dashboard-appointment-mobile-item--next" : ""}`}
            data-testid={isNext ? "dashboard-next-appointment-row" : undefined}
          >
            <button
              type="button"
              className="dashboard-appointment-mobile-row"
              aria-expanded={isExpanded}
              aria-controls={panelId}
              onClick={() => toggleRow(row.id)}
            >
              <div className="dashboard-appointment-mobile-primary">
                <span className="dashboard-appointment-mobile-time">
                  {row.timeLabel}
                  {isNext && (
                    <span className="badge text-bg-warning ms-1 dashboard-next-badge">
                      Próximo
                    </span>
                  )}
                </span>
                <span className="dashboard-appointment-mobile-client">
                  {row.clientLabel}
                </span>
              </div>
              <div className="dashboard-appointment-mobile-meta">
                <span className={`badge ${row.statusBadgeClass}`}>
                  {row.statusLabel}
                </span>
                <span
                  className={`dashboard-appointment-mobile-chevron bi ${
                    isExpanded ? "bi-chevron-up" : "bi-chevron-down"
                  }`}
                  aria-hidden
                />
              </div>
            </button>
            <div
              id={panelId}
              className="dashboard-appointment-mobile-panel"
              hidden={!isExpanded}
            >
              <dl>
                <dt>Dia</dt>
                <dd>{row.dateLabel}</dd>
                <dt>Serviço</dt>
                <dd>{row.serviceLabel}</dd>
                {showEmployeeInPanel && (
                  <>
                    <dt>Profissional</dt>
                    <dd>{row.employeeLabel}</dd>
                  </>
                )}
              </dl>
              {showStatusActions && onStatusAction && (
                <AppointmentStatusActionButtons
                  appointment={row.appointment}
                  canStatus={canStatus}
                  pendingAction={pending}
                  uiNowISO={uiNowISO}
                  size="touch"
                  className="table-actions dashboard-agenda-mobile-actions"
                  onStatusAction={onStatusAction}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function DashboardAppointments({
  appointments,
  clientNames,
  serviceNames,
  employeeNames,
  timezone,
  title,
  emptyMessage,
  listTestIdBase,
  showEmployeeColumn = true,
  enableStatusActions = false,
  canStatus = false,
  nextHighlightAppointmentId = null,
  pendingStatusAction = null,
  onStatusAction,
  uiNowISO,
}: Props) {
  const rows = appointments.map((apt) =>
    buildAppointmentDisplay(
      apt,
      clientNames,
      serviceNames,
      employeeNames,
      timezone,
    ),
  );

  const showActionsColumn = enableStatusActions && Boolean(onStatusAction);

  return (
    <div className="card dashboard-agenda-card table-card mb-4">
      <div className="card-header">
        <h2 className="h6 mb-0">{title}</h2>
        {appointments.length > 0 && (
          <span className="dashboard-agenda-count">{appointments.length}</span>
        )}
      </div>
      {appointments.length === 0 ? (
        <div className="card-body py-3">
          <EmptyState title={emptyMessage} icon="○" />
        </div>
      ) : (
        <>
          <div
            className="d-none d-md-block"
            data-testid={`${listTestIdBase}-desktop`}
          >
            <AppointmentTable
              rows={rows}
              showEmployeeColumn={showEmployeeColumn}
              showActionsColumn={showActionsColumn}
              nextHighlightAppointmentId={nextHighlightAppointmentId}
              canStatus={canStatus}
              pendingStatusAction={pendingStatusAction}
              onStatusAction={onStatusAction}
              uiNowISO={uiNowISO}
            />
          </div>
          <div
            className="entity-list-mobile d-md-none mt-3 px-3 pb-3"
            data-testid={`${listTestIdBase}-mobile`}
          >
            <AppointmentMobileList
              rows={rows}
              listTestIdBase={listTestIdBase}
              showEmployeeInPanel={showEmployeeColumn}
              showStatusActions={showActionsColumn}
              nextHighlightAppointmentId={nextHighlightAppointmentId}
              canStatus={canStatus}
              pendingStatusAction={pendingStatusAction}
              onStatusAction={onStatusAction}
              uiNowISO={uiNowISO}
            />
          </div>
        </>
      )}
    </div>
  );
}