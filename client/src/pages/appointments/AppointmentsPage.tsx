import "../../styles/appointments-calendar.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import { useLocation } from "react-router-dom";
import AppointmentScheduleFilters from "../../components/appointments/AppointmentScheduleFilters";
import {
  EMPTY_APPOINTMENT_FILTER_CRITERIA,
  filterAppointments,
  hasActiveFilters,
} from "../../config/appointmentFilters";
import type { AppointmentFilterCriteria } from "../../config/appointmentFilters";
import AppointmentForm from "../../components/appointments/AppointmentForm";
import DeleteAppointmentModal from "../../components/appointments/DeleteAppointmentModal";
import AppointmentsListView from "../../components/appointments/AppointmentsListView";
import AppointmentsViewSwitcher from "../../components/appointments/AppointmentsViewSwitcher";
import CalendarView from "../../components/appointments/CalendarView";
import { getAppointmentAbilities } from "../../config/appointmentPermissions";
import {
  appointmentsForDay,
  isInstantInPast,
} from "../../config/appointmentCalendar";
import {
  parseAppointmentsDeepLink,
  resolveStaffAppointmentsEntryView,
} from "../../config/appointmentsDeepLink";
import { findNextOperationalAppointmentId } from "../../config/dashboardNextAppointment";
import { DEFAULT_DATA_STALE_MS } from "../../config/dataCache";
import { useAppointmentsNavigation } from "../../hooks/useAppointmentsNavigation";
import { useAppointmentsSchedule } from "../../hooks/useAppointmentsSchedule";
import { useAppointmentsUiTick } from "../../hooks/useAppointmentsUiTick";
import { useAppointmentStatusActions } from "../../hooks/useAppointmentStatusActions";
import { useDashboardVisibilityRefresh } from "../../hooks/useDashboardVisibilityRefresh";
import { useAppSelector } from "../../store";
import { selectCompanyTimezone } from "../../store/slices/companySlice";
import type { Appointment } from "../../types/appointment";
import AutoDismissAlert from "../../components/common/AutoDismissAlert";
import PageHeader from "../../components/common/PageHeader";
import type { EmployeeRole } from "../../types/employee";

const CAN_LIST_EMPLOYEES_ROLES: EmployeeRole[] = ["OWNER", "ADMIN", "MANAGER"];

export default function AppointmentsPage() {
  const location = useLocation();
  const currentUser = useAppSelector((state) => state.auth.user);
  const timezone = useAppSelector(selectCompanyTimezone);
  const actorRole = currentUser?.role ?? null;
  const entryDeepLink = useMemo(
    () => parseAppointmentsDeepLink(location.search),
    [location.search],
  );
  const entryDateKey = useMemo(
    () =>
      entryDeepLink.dateKey ??
      DateTime.now().setZone(timezone).toISODate() ??
      "",
    [entryDeepLink.dateKey, timezone],
  );
  const entryViewType = useMemo(
    () => resolveStaffAppointmentsEntryView(actorRole, entryDeepLink),
    [actorRole, entryDeepLink],
  );
  const { canList, canCreate, canUpdate, canStatus, canDelete } =
    getAppointmentAbilities(actorRole);

  const canListEmployees =
    currentUser?.role != null &&
    CAN_LIST_EMPLOYEES_ROLES.includes(currentUser.role);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingAppointment, setEditingAppointment] =
    useState<Appointment | null>(null);
  const [formReadOnly, setFormReadOnly] = useState(false);
  const [deletingAppointment, setDeletingAppointment] =
    useState<Appointment | null>(null);

  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);
  const [prefillTime, setPrefillTime] = useState<string | undefined>(undefined);
  const [prefillEmployeeId, setPrefillEmployeeId] = useState<
    string | undefined
  >(undefined);

  const [filterCriteria, setFilterCriteria] =
    useState<AppointmentFilterCriteria>(EMPTY_APPOINTMENT_FILTER_CRITERIA);

  const openCreate = useCallback(
    (date?: string, time?: string, employeeId?: string) => {
      setEditingAppointment(null);
      setFormReadOnly(false);
      setPrefillDate(date);
      setPrefillTime(time);
      setPrefillEmployeeId(employeeId);
      setFormOpen(true);
    },
    [],
  );

  const {
    viewType,
    setViewType,
    currentDateKey,
    monthFocusedDateKey,
    todayKey,
    isMobileCalendar,
    showCalendar,
    handleMonthDaySelect,
    handleCalendarDayClick,
    handleCalendarOverflowDayClick,
    handleCreateForMonthDay,
    handleCalendarSlotClick,
    periodLabel,
    handleToolbarPrev,
    handleToolbarNext,
    handleToolbarToday,
  } = useAppointmentsNavigation({
    timezone,
    onOpenCreate: openCreate,
    initialViewType: entryViewType,
    initialDateKey: entryDateKey,
  });

  const {
    appointments,
    clients,
    services,
    employees,
    clientNames,
    serviceNames,
    employeeNames,
    isLoading,
    loadError,
    relatedError,
    clearRelatedError,
    loadAppointments,
  } = useAppointmentsSchedule({
    canList,
    viewType,
    currentDateKey,
    timezone,
    actorRole,
    canListEmployees,
  });

  const lastAppointmentsFetchAtRef = useRef(0);

  useEffect(() => {
    if (!isLoading && !loadError) {
      lastAppointmentsFetchAtRef.current = Date.now();
    }
  }, [isLoading, loadError, appointments]);

  const {
    successMessage: statusSuccessMessage,
    actionError,
    setActionError,
    setSuccessMessage: setStatusSuccessMessage,
    pendingStatusAction,
    handleStatusAction,
  } = useAppointmentStatusActions({
    onSuccess: () => void loadAppointments(),
  });

  useDashboardVisibilityRefresh({
    enabled: canList && (viewType === "day" || viewType === "list"),
    isInitialLoading: isLoading,
    shouldRefresh: () =>
      Date.now() - lastAppointmentsFetchAtRef.current >=
      DEFAULT_DATA_STALE_MS,
    onRefresh: () => {
      void loadAppointments();
    },
  });

  const uiNowISO = useAppointmentsUiTick(canList);

  const visibleAppointments = useMemo(
    () => filterAppointments(appointments, filterCriteria),
    [appointments, filterCriteria],
  );

  const nextDayAppointmentId = useMemo(() => {
    if (viewType !== "day") {
      return null;
    }
    const dayAppointments = appointmentsForDay(
      visibleAppointments,
      currentDateKey,
      timezone,
    );
    return findNextOperationalAppointmentId(dayAppointments, uiNowISO);
  }, [viewType, visibleAppointments, currentDateKey, timezone, uiNowISO]);

  const filtersActive = hasActiveFilters(filterCriteria);

  const clearFilters = useCallback(() => {
    setFilterCriteria(EMPTY_APPOINTMENT_FILTER_CRITERIA);
  }, []);

  function nameFor(map: Map<string, string>, id: string): string {
    return map.get(id) ?? "—";
  }

  function openEdit(appointment: Appointment) {
    setEditingAppointment(appointment);
    setFormReadOnly(false);
    setPrefillDate(undefined);
    setPrefillTime(undefined);
    setPrefillEmployeeId(undefined);
    setFormOpen(true);
  }

  /** Detalhes somente leitura de um agendamento histórico (startAt no passado). */
  function openDetails(appointment: Appointment) {
    setEditingAppointment(appointment);
    setFormReadOnly(true);
    setPrefillDate(undefined);
    setPrefillTime(undefined);
    setPrefillEmployeeId(undefined);
    setFormOpen(true);
  }

  function handleFormClose() {
    setFormOpen(false);
    setEditingAppointment(null);
    setFormReadOnly(false);
    setPrefillDate(undefined);
    setPrefillTime(undefined);
    setPrefillEmployeeId(undefined);
  }

  function handleSaved(_appointment: Appointment) {
    setSuccessMessage(
      editingAppointment
        ? "Agendamento atualizado com sucesso."
        : "Agendamento criado com sucesso.",
    );
    handleFormClose();
    void loadAppointments();
  }

  function handleDeleted() {
    setSuccessMessage("Agendamento removido com sucesso.");
    setDeletingAppointment(null);
    void loadAppointments();
  }

  function handleCalendarAppointmentClick(appointment: Appointment) {
    if (isInstantInPast(appointment.startAt)) {
      openDetails(appointment);
    } else {
      openEdit(appointment);
    }
  }

  if (!canList) {
    return (
      <section>
        <div className="mb-3">
          <h1 className="h3 mb-0">Agendamentos</h1>
        </div>
        <div className="alert alert-warning" role="alert">
          Não tem permissão para aceder a esta página.
        </div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader title="Agendamentos" description="Consulte a agenda e acompanhe o estado de cada atendimento." actions={canCreate && <button type="button" className="btn btn-primary" onClick={() => openCreate()}>Novo agendamento</button>} />

      <AutoDismissAlert
        message={successMessage ?? statusSuccessMessage}
        onDismiss={() => {
          setSuccessMessage(null);
          setStatusSuccessMessage(null);
        }}
      />
      <AutoDismissAlert
        message={actionError}
        variant="danger"
        onDismiss={() => setActionError(null)}
      />
      <AutoDismissAlert
        message={relatedError}
        variant="warning"
        onDismiss={clearRelatedError}
      />

      <div className="appointments-schedule-toolbar">
        <AppointmentsViewSwitcher
          viewType={viewType}
          onViewTypeChange={setViewType}
          label={periodLabel}
          onPrev={handleToolbarPrev}
          onNext={handleToolbarNext}
          onToday={handleToolbarToday}
        />
        <AppointmentScheduleFilters
          criteria={filterCriteria}
          onCriteriaChange={setFilterCriteria}
          employees={employees}
          showEmployeeFilter={canListEmployees}
        />
      </div>

      {showCalendar && (
        <div className="appointments-calendar-panel">
          <CalendarView
            appointments={visibleAppointments}
            clientNames={clientNames}
            serviceNames={serviceNames}
            viewType={viewType}
            currentDateKey={currentDateKey}
            onDayClick={handleCalendarDayClick}
            onSlotClick={handleCalendarSlotClick}
            onAppointmentClick={handleCalendarAppointmentClick}
            todayKey={todayKey}
            month={{
              monthFocusedDateKey,
              onMonthDaySelect: handleMonthDaySelect,
              onOverflowDayClick: handleCalendarOverflowDayClick,
              onCreateForDay: handleCreateForMonthDay,
              canCreate,
              isMobileViewport: isMobileCalendar,
            }}
            timeGrid={{
              isMobileViewport: isMobileCalendar,
              preferOperationalDayAgenda: canStatus,
              canCreate,
              onCreateForDay: handleCreateForMonthDay,
              canStatus,
              pendingStatusAction,
              onStatusAction: (appointment, action) =>
                void handleStatusAction(appointment, action),
              uiNowISO,
              nextHighlightAppointmentId: nextDayAppointmentId,
            }}
            isLoading={isLoading}
            loadError={loadError}
            onLoadRetry={() => void loadAppointments()}
          />
        </div>
      )}

      {!showCalendar && (
        <AppointmentsListView
          isLoading={isLoading}
          loadError={loadError}
          onRetry={() => void loadAppointments()}
          appointments={visibleAppointments}
          emptyVariant={
            !isLoading &&
            !loadError &&
            appointments.length > 0 &&
            visibleAppointments.length === 0 &&
            filtersActive
              ? "filters"
              : "period"
          }
          onClearFilters={clearFilters}
          timezone={timezone}
          clientNames={clientNames}
          serviceNames={serviceNames}
          employeeNames={employeeNames}
          canCreate={canCreate}
          canUpdate={canUpdate}
          canStatus={canStatus}
          canDelete={canDelete}
          pendingStatusAction={pendingStatusAction}
          onCreate={() => openCreate()}
          onViewDetails={openDetails}
          onEdit={openEdit}
          onStatusAction={(appointment, action) =>
            void handleStatusAction(appointment, action)
          }
          onDeleteRequest={setDeletingAppointment}
          uiNowISO={uiNowISO}
          showEmployeeColumn={canListEmployees}
        />
      )}

      {!isLoading &&
        !loadError &&
        viewType !== "list" &&
        appointments.length > 0 &&
        visibleAppointments.length === 0 &&
        filtersActive && (
          <div className="text-center py-5 text-muted">
            <p>Nenhum agendamento corresponde aos filtros seleccionados.</p>
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={clearFilters}
            >
              Limpar filtros
            </button>
          </div>
        )}

      {!isLoading &&
        !loadError &&
        viewType !== "list" &&
        appointments.length === 0 && (
          <div className="text-center py-5 text-muted">
            <p>Nenhum agendamento encontrado para este período.</p>
            {canCreate && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openCreate()}
              >
                Registar agendamento
              </button>
            )}
          </div>
        )}

      {formOpen && (
        <AppointmentForm
          isOpen
          appointment={editingAppointment}
          clients={clients}
          services={services}
          employees={employees}
          appointments={appointments}
          onClose={handleFormClose}
          onSaved={handleSaved}
          onConflict={() => void loadAppointments()}
          timezone={timezone}
          initialDate={prefillDate}
          initialTime={prefillTime}
          initialEmployeeId={prefillEmployeeId}
          readOnly={formReadOnly}
          uiNowISO={uiNowISO}
        />
      )}

      {deletingAppointment && (
        <DeleteAppointmentModal
          isOpen
          appointment={deletingAppointment}
          clientName={nameFor(clientNames, deletingAppointment.clientId)}
          onClose={() => setDeletingAppointment(null)}
          onDeleted={handleDeleted}
        />
      )}

    </section>
  );
}
