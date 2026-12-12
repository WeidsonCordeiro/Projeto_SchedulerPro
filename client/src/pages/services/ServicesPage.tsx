import { useCallback, useEffect, useState } from "react";
import servicesApi from "../../api/endpoints/services.api";
import { getApiError, getFriendlyErrorMessage, getPageLoadErrorPresentation } from "../../api/errors";
import ServiceForm from "../../components/services/ServiceForm";
import DeleteServiceModal from "../../components/services/DeleteServiceModal";
import { getServiceAbilities } from "../../config/servicePermissions";
import { useAppSelector } from "../../store";
import { selectCompany } from "../../store/slices/companySlice";
import type { Service } from "../../types/service";
import AutoDismissAlert from "../../components/common/AutoDismissAlert";
import PageHeader from "../../components/common/PageHeader";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import LoadingState from "../../components/common/LoadingState";
import DashboardCard from "../../components/common/DashboardCard";

function formatPrice(price: number): string {
  return price.toLocaleString("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function ServicesPage() {
  const user = useAppSelector((state) => state.auth.user);
  const company = useAppSelector(selectCompany);
  const companyIsActive = company?.isActive;
  const { canCreate, canUpdate, canDelete } = getServiceAbilities(
    user?.role ?? null
  );

  const [services, setServices] = useState<Service[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorRetryable, setLoadErrorRetryable] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [deletingService, setDeletingService] = useState<Service | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadServices = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await servicesApi.getServices();
      setServices(response.data ?? []);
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
    void loadServices();
  }, [loadServices]);

  function openCreate() {
    setEditingService(null);
    setFormOpen(true);
  }

  function openEdit(service: Service) {
    setEditingService(service);
    setFormOpen(true);
  }

  function handleFormClose() {
    setFormOpen(false);
    setEditingService(null);
  }

  function handleSaved(_service: Service) {
    setSuccessMessage(
      editingService
        ? "Serviço atualizado com sucesso."
        : "Serviço criado com sucesso."
    );
    setFormOpen(false);
    setEditingService(null);
    void loadServices();
  }

  function handleDeleted() {
    setSuccessMessage("Serviço excluído com sucesso.");
    setDeletingService(null);
    void loadServices();
  }

  async function handleToggleActive(service: Service) {
    setActionError(null);
    setTogglingId(service.id);
    try {
      if (service.isActive) {
        await servicesApi.deactivateService(service.id);
        setSuccessMessage("Serviço desativado com sucesso.");
      } else {
        await servicesApi.activateService(service.id);
        setSuccessMessage("Serviço ativado com sucesso.");
      }
      void loadServices();
    } catch (error) {
      const failure = getApiError(error);
      setActionError(getFriendlyErrorMessage(failure));
    } finally {
      setTogglingId(null);
    }
  }

  const serviceActionsVisible = canUpdate || canDelete;

  function renderServiceRowActions(service: Service) {
    return (
      <div className="table-actions">
        {canUpdate && (
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            onClick={() => openEdit(service)}
            disabled={togglingId === service.id}
          >
            Editar
          </button>
        )}
        {canUpdate && (
          <button
            type="button"
            className={`btn btn-sm ${
              service.isActive
                ? "btn-outline-secondary"
                : "btn-outline-success"
            }`}
            onClick={() => void handleToggleActive(service)}
            disabled={togglingId === service.id}
          >
            {togglingId === service.id
              ? "Aguarde..."
              : service.isActive
                ? "Desativar"
                : "Ativar"}
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            onClick={() => setDeletingService(service)}
            disabled={togglingId === service.id}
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
        title="Serviços"
        description="Defina os serviços, durações e preços oferecidos pela empresa."
        actions={
          canCreate && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreate}
            >
              Novo serviço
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

      {!isLoading && !loadError && services.length > 0 && (
        // <div className="service-summary mb-3">
        //   <span>
        //     <strong>
        //       {services.filter((service) => service.isActive).length}
        //     </strong>{" "}
        //     serviços ativos
        //   </span>
        //   <span>
        //     <strong>{services.length}</strong> no catálogo
        //   </span>
        // </div>
        <div className="row g-3 dashboard-kpis">
          <div className="col-12 col-md-6">
            <DashboardCard
              title="Serviços ativos"
              value={services.filter((service) => service.isActive).length}
              icon="bi-calendar-check"
            />
          </div>
          <div className="col-12 col-md-6">
            <DashboardCard
              title="No catálogo"
              value={services.length}
              icon="bi-calendar-check"
            />
          </div>
        </div>
      )}

      {isLoading && <LoadingState label="A carregar serviços…" />}

      {!isLoading && loadError && (
        <ErrorState
          message={loadError}
          onRetry={
            loadErrorRetryable ? () => void loadServices() : undefined
          }
        />
      )}

      {!isLoading && !loadError && services.length === 0 && (
        <EmptyState
          title="Nenhum serviço registado."
          description="Ainda não tem serviços. Registe os serviços oferecidos para agilizar novos agendamentos."
          action={
            canCreate && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={openCreate}
              >
                Registar primeiro serviço
              </button>
            )
          }
        />
      )}

      {!isLoading && !loadError && services.length > 0 && (
        <>
          <div
            className="card table-card mt-3 d-none d-xl-block"
            data-testid="services-list-desktop"
            role="region"
            aria-label="Lista de serviços"
          >
            <div className="table-responsive">
              <table className="table table-hover align-middle">
                <thead>
                  <tr>
                    <th scope="col">Serviço</th>
                    <th scope="col">Duração</th>
                    <th scope="col">Preço</th>
                    <th scope="col">Status</th>
                    {serviceActionsVisible && <th scope="col">Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {services.map((service) => (
                    <tr key={service.id}>
                      <td>
                        {service.name}
                        {service.description && (
                          <span className="table-subline">
                            {service.description}
                          </span>
                        )}
                      </td>
                      <td>{service.duration} min</td>
                      <td>{formatPrice(service.price)}</td>
                      <td>
                        {service.isActive ? (
                          <span className="badge text-bg-success">Ativo</span>
                        ) : (
                          <span className="badge text-bg-secondary">
                            Inativo
                          </span>
                        )}
                      </td>
                      {serviceActionsVisible && (
                        <td>{renderServiceRowActions(service)}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <section
            className="entity-list-tablet d-none d-md-block d-xl-none mt-3"
            data-testid="services-list-tablet"
            aria-label="Lista de serviços"
          >
            {services.map((service) => (
              <div key={service.id} className="card entity-tablet-card">
                <div className="card-body py-3">
                  <div className="entity-tablet-card-title-row mb-2">
                    <h2 className="h6 mb-0 entity-tablet-service-name">
                      {service.name}
                    </h2>
                    {service.isActive ? (
                      <span className="badge text-bg-success flex-shrink-0">
                        Ativo
                      </span>
                    ) : (
                      <span className="badge text-bg-secondary flex-shrink-0">
                        Inativo
                      </span>
                    )}
                  </div>
                  {service.description && (
                    <p className="entity-tablet-service-description mb-2 mb-sm-3">
                      {service.description}
                    </p>
                  )}
                  <div className="row g-2 entity-tablet-service-meta-row">
                    <div className="col-sm-6">
                      <span className="small text-muted text-uppercase fw-semibold d-block mb-0">
                        Duração
                      </span>
                      <span>{service.duration} min</span>
                    </div>
                    <div className="col-sm-6">
                      <span className="small text-muted text-uppercase fw-semibold d-block mb-0">
                        Preço
                      </span>
                      <span>{formatPrice(service.price)}</span>
                    </div>
                  </div>
                </div>
                {serviceActionsVisible && (
                  <div className="card-footer bg-transparent border-top-0 pt-0">
                    {renderServiceRowActions(service)}
                  </div>
                )}
              </div>
            ))}
          </section>

          <section
            className="entity-list-mobile d-md-none mt-3"
            data-testid="services-list-mobile"
            aria-label="Lista de serviços"
          >
            {services.map((service) => (
              <div key={service.id} className="card">
                <div className="card-body">
                  <h2 className="h6 mb-1">{service.name}</h2>
                  {service.description && (
                    <p
                      className="table-subline entity-card-description mb-2"
                      title={service.description}
                    >
                      {service.description}
                    </p>
                  )}
                  <p className="mb-2 small">
                    {service.duration} min · {formatPrice(service.price)}
                  </p>
                  {service.isActive ? (
                    <span className="badge text-bg-success">Ativo</span>
                  ) : (
                    <span className="badge text-bg-secondary">Inativo</span>
                  )}
                </div>
                {serviceActionsVisible && (
                  <div className="card-footer bg-transparent border-top-0 pt-0">
                    {renderServiceRowActions(service)}
                  </div>
                )}
              </div>
            ))}
          </section>
        </>
      )}

      {formOpen && (
        <ServiceForm
          isOpen
          service={editingService}
          onClose={handleFormClose}
          onSaved={handleSaved}
        />
      )}

      {deletingService && (
        <DeleteServiceModal
          isOpen
          service={deletingService}
          onClose={() => setDeletingService(null)}
          onDeleted={handleDeleted}
        />
      )}
    </section>
  );
}
