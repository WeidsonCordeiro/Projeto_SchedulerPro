import { useCallback, useEffect, useState } from "react";
import employeesApi from "../../api/endpoints/employees.api";
import { getApiError, getFriendlyErrorMessage, getPageLoadErrorPresentation } from "../../api/errors";
import DeleteEmployeeModal from "../../components/employees/DeleteEmployeeModal";
import EmployeeForm from "../../components/employees/EmployeeForm";
import { getEmployeeAbilities } from "../../config/employeePermissions";
import { useAppSelector } from "../../store";
import { selectCompany } from "../../store/slices/companySlice";
import type { Employee } from "../../types/employee";
import type { Role } from "../../types/auth";
import AutoDismissAlert from "../../components/common/AutoDismissAlert";
import PageHeader from "../../components/common/PageHeader";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import LoadingState from "../../components/common/LoadingState";
import ImageAvatar from "../../components/common/ImageAvatar";
import DashboardCard from "../../components/common/DashboardCard";

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("pt-PT");
}

const ROLE_BADGE_CLASS: Record<Role, string> = {
  OWNER: "text-bg-primary",
  ADMIN: "text-bg-info",
  MANAGER: "text-bg-warning",
  EMPLOYEE: "text-bg-secondary",
  CLIENT: "text-bg-dark",
};

export default function EmployeesPage() {
  const currentUser = useAppSelector((state) => state.auth.user);
  const company = useAppSelector(selectCompany);
  const companyIsActive = company?.isActive;
  const actorRole = currentUser?.role ?? null;
  const { canList, canCreate, canEdit, canActivate, canDeactivate, canDelete } =
    getEmployeeAbilities(actorRole);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorRetryable, setLoadErrorRetryable] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [deletingEmployee, setDeletingEmployee] = useState<Employee | null>(
    null
  );
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadEmployees = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await employeesApi.getEmployees();
      /**
       * O backend já exclui CLIENT da listagem de funcionários; este
       * filtro defensivo garante que contas de acesso ao Portal do
       * Cliente nunca sejam tratadas como funcionários na interface.
       */
      setEmployees((response.data ?? []).filter((e) => e.role !== "CLIENT"));
    } catch (error) {
      const presentation = getPageLoadErrorPresentation(
        getApiError(error),
        companyIsActive,
      );
      setLoadError(presentation.message);
      setLoadErrorRetryable(presentation.retryable);
    } finally {
      setIsLoading(false);
    }
  }, [companyIsActive]);

  useEffect(() => {
    if (!canList) {
      return;
    }
    void loadEmployees();
  }, [canList, loadEmployees]);

  function openCreate() {
    setEditingEmployee(null);
    setFormOpen(true);
  }

  function openEdit(employee: Employee) {
    setEditingEmployee(employee);
    setFormOpen(true);
  }

  function handleFormClose() {
    setFormOpen(false);
    setEditingEmployee(null);
  }

  function handleSaved() {
    setSuccessMessage(
      editingEmployee
        ? "Funcionário atualizado com sucesso."
        : "Funcionário criado com sucesso."
    );
    setFormOpen(false);
    setEditingEmployee(null);
    void loadEmployees();
  }

  function handleDeleted() {
    setSuccessMessage("Funcionário excluído com sucesso.");
    setDeletingEmployee(null);
    void loadEmployees();
  }

  function handlePhotoUpdated(updated: Employee) {
    setEmployees((prev) =>
      prev.map((employee) =>
        employee.id === updated.id
          ? { ...employee, avatar: updated.avatar ?? null }
          : employee
      )
    );
  }

  async function handleToggle(employee: Employee, activate: boolean) {
    setActionError(null);
    setTogglingId(employee.id);
    try {
      if (activate) {
        await employeesApi.activateEmployee(employee.id);
        setSuccessMessage("Funcionário ativado com sucesso.");
      } else {
        await employeesApi.deactivateEmployee(employee.id);
        setSuccessMessage("Funcionário desativado com sucesso.");
      }
      void loadEmployees();
    } catch (error) {
      const failure = getApiError(error);
      setActionError(getFriendlyErrorMessage(failure));
    } finally {
      setTogglingId(null);
    }
  }

  if (!canList) {
    return (
      <section>
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h1 className="h3 mb-0">Funcionários</h1>
        </div>
        <div className="alert alert-warning" role="alert">
          Não tem permissão para aceder a esta página.
        </div>
      </section>
    );
  }

  const actionsVisible = canEdit || canActivate || canDeactivate || canDelete;
  const activeCount = employees.filter(
    (employee) => employee.isActive !== false
  ).length;
  const managerCount = employees.filter(
    (employee) => employee.role === "MANAGER"
  ).length;

  function renderEmployeeRowActions(employee: Employee) {
    const isSelf = employee.id === currentUser?.id;
    return (
      <div className="table-actions">
        {canEdit && (
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            onClick={() => openEdit(employee)}
            disabled={togglingId === employee.id}
          >
            Editar
          </button>
        )}
        {!isSelf && canDeactivate && employee.isActive !== false && (
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => void handleToggle(employee, false)}
            disabled={togglingId === employee.id}
          >
            {togglingId === employee.id ? "Aguarde..." : "Desativar"}
          </button>
        )}
        {!isSelf && canActivate && employee.isActive === false && (
          <button
            type="button"
            className="btn btn-sm btn-outline-success"
            onClick={() => void handleToggle(employee, true)}
            disabled={togglingId === employee.id}
          >
            {togglingId === employee.id ? "Aguarde..." : "Ativar"}
          </button>
        )}
        {!isSelf && canDelete && (
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            onClick={() => setDeletingEmployee(employee)}
            disabled={togglingId === employee.id}
          >
            Excluir
          </button>
        )}
      </div>
    );
  }

  return (
    <section>
      <PageHeader
        title="Funcionários"
        description="Organize a equipa e as permissões de acesso ao sistema."
        actions={
          canCreate && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreate}
            >
              Novo funcionário
            </button>
          )
        }
      />

      <AutoDismissAlert
        message={successMessage}
        onDismiss={() => setSuccessMessage(null)}
      />
      <AutoDismissAlert
        message={actionError}
        variant="danger"
        onDismiss={() => setActionError(null)}
      />

      {!isLoading && !loadError && employees.length > 0 && (
        <div className="row g-3 dashboard-kpis">
          <div className="col-12 col-md-4">
            <DashboardCard
              title="Total da equipa"
              value={employees.length}
              icon="bi-calendar-check"
            />
          </div>
          <div className="col-12 col-md-4">
            <DashboardCard title="Ativos" value={activeCount} icon="bi-clock" />
          </div>
          <div className="col-12 col-md-4">
            <DashboardCard
              title="Managers"
              value={managerCount}
              icon="bi-check-circle"
            />
          </div>
        </div>
      )}

      {isLoading && <LoadingState label="A carregar funcionários…" />}

      {!isLoading && loadError && (
        <ErrorState
          message={loadError}
          onRetry={
            loadErrorRetryable ? () => void loadEmployees() : undefined
          }
        />
      )}

      {!isLoading && !loadError && employees.length === 0 && (
        <EmptyState
          title="Nenhum funcionário registado."
          description="Ainda não tem funcionários. Adicione a equipa que participa dos seus agendamentos."
          action={
            canCreate && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={openCreate}
              >
                Registar primeiro funcionário
              </button>
            )
          }
        />
      )}

      {!isLoading && !loadError && employees.length > 0 && (
        <>
          <div
            className="card table-card mt-3 d-none d-xl-block"
            data-testid="employees-list-desktop"
            role="region"
            aria-label="Lista de funcionários"
          >
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead>
                  <tr>
                    <th scope="col">Funcionário</th>
                    <th scope="col">E-mail</th>
                    <th scope="col">Perfil</th>
                    <th scope="col">Status</th>
                    <th scope="col">Adicionado em</th>
                    {actionsVisible && <th scope="col">Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {employees.map((employee) => {
                    const isSelf = employee.id === currentUser?.id;
                    return (
                      <tr key={employee.id}>
                        <td>
                          <div className="person-cell">
                            <ImageAvatar
                              image={employee.avatar}
                              name={employee.name}
                              size="sm"
                              shape="rounded"
                              alt=""
                            />
                            <span>
                              <strong className="d-block">{employee.name}</strong>
                              {isSelf && (
                                <span className="table-subline">A sua conta</span>
                              )}
                            </span>
                          </div>
                        </td>
                        <td>{employee.email}</td>
                        <td>
                          <span
                            className={`badge ${ROLE_BADGE_CLASS[employee.role]}`}
                          >
                            {employee.role}
                          </span>
                        </td>
                        <td>
                          {employee.isActive === false ? (
                            <span className="badge text-bg-secondary">
                              Inativo
                            </span>
                          ) : (
                            <span className="badge text-bg-success">Ativo</span>
                          )}
                        </td>
                        <td>{formatDate(employee.createdAt)}</td>
                        {actionsVisible && (
                          <td>{renderEmployeeRowActions(employee)}</td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <section
            className="entity-list-tablet d-none d-md-block d-xl-none mt-3"
            data-testid="employees-list-tablet"
            aria-label="Lista de funcionários"
          >
            {employees.map((employee) => {
              const isSelf = employee.id === currentUser?.id;
              return (
                <div key={employee.id} className="card entity-tablet-card">
                  <div className="card-body py-3">
                    <div className="entity-tablet-card-head">
                      <ImageAvatar
                        image={employee.avatar}
                        name={employee.name}
                        size="sm"
                        shape="rounded"
                        alt=""
                      />
                      <div className="entity-tablet-card-main">
                        <div className="entity-tablet-card-title-row">
                          <div className="entity-tablet-card-title-text">
                            <strong className="d-block">{employee.name}</strong>
                            {isSelf && (
                              <span className="table-subline">A sua conta</span>
                            )}
                          </div>
                          {employee.isActive === false ? (
                            <span className="badge text-bg-secondary flex-shrink-0">
                              Inativo
                            </span>
                          ) : (
                            <span className="badge text-bg-success flex-shrink-0">
                              Ativo
                            </span>
                          )}
                        </div>
                        <p className="entity-tablet-card-email mb-2">
                          {employee.email}
                        </p>
                        <div className="entity-tablet-card-meta">
                          <span
                            className={`badge ${ROLE_BADGE_CLASS[employee.role]}`}
                          >
                            {employee.role}
                          </span>
                          <span className="small text-muted">
                            Adicionado em {formatDate(employee.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  {actionsVisible && (
                    <div className="card-footer bg-transparent border-top-0 pt-0">
                      {renderEmployeeRowActions(employee)}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          <section
            className="entity-list-mobile d-md-none mt-3"
            data-testid="employees-list-mobile"
            aria-label="Lista de funcionários"
          >
            {employees.map((employee) => {
              const isSelf = employee.id === currentUser?.id;
              return (
                <div key={employee.id} className="card">
                  <div className="card-body">
                    <div className="person-cell mb-2">
                      <ImageAvatar
                        image={employee.avatar}
                        name={employee.name}
                        size="sm"
                        shape="rounded"
                        alt=""
                      />
                      <span>
                        <strong className="d-block">{employee.name}</strong>
                        {isSelf && (
                          <span className="table-subline">A sua conta</span>
                        )}
                      </span>
                    </div>
                    <p className="mb-2 small text-muted entity-card-email">
                      {employee.email}
                    </p>
                    <div className="d-flex flex-wrap gap-2 mb-2">
                      <span
                        className={`badge ${ROLE_BADGE_CLASS[employee.role]}`}
                      >
                        {employee.role}
                      </span>
                      {employee.isActive === false ? (
                        <span className="badge text-bg-secondary">Inativo</span>
                      ) : (
                        <span className="badge text-bg-success">Ativo</span>
                      )}
                    </div>
                    <p className="mb-0 small text-muted">
                      Adicionado em {formatDate(employee.createdAt)}
                    </p>
                  </div>
                  {actionsVisible && (
                    <div className="card-footer bg-transparent border-top-0 pt-0">
                      {renderEmployeeRowActions(employee)}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </>
      )}

      {formOpen && (
        <EmployeeForm
          isOpen
          employee={editingEmployee}
          actorRole={actorRole}
          currentUserId={currentUser?.id ?? null}
          onClose={handleFormClose}
          onSaved={handleSaved}
          onPhotoUpdated={handlePhotoUpdated}
        />
      )}

      {deletingEmployee && (
        <DeleteEmployeeModal
          isOpen
          employee={deletingEmployee}
          onClose={() => setDeletingEmployee(null)}
          onDeleted={handleDeleted}
        />
      )}
    </section>
  );
}
