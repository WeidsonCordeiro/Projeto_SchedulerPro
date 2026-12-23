import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { completeSessionLogout } from "../../app/completeSessionLogout";
import companyApi from "../../api/endpoints/company.api";
import { getApiError, getFriendlyErrorMessage } from "../../api/errors";
import CompanyForm from "../../components/company/CompanyForm";
import DestructiveConfirmModal from "../../components/common/DestructiveConfirmModal";
import { getCompanyAbilities } from "../../config/companyPermissions";
import { useAppDispatch, useAppSelector } from "../../store";
import { commitCompanyToStore } from "../../store/companySessionSync";
import type { Company, OperationRequest } from "../../types/company";
import AutoDismissAlert from "../../components/common/AutoDismissAlert";
import PageHeader from "../../components/common/PageHeader";
import ErrorState from "../../components/common/ErrorState";
import LoadingState from "../../components/common/LoadingState";
import ImageAvatar from "../../components/common/ImageAvatar";
import { env } from "../../config/env";
import { getPublicBookingUrl } from "../../config/publicBookingUrl";

function CompanyReadOnlyProfile({ company }: { company: Company }) {
  return (
    <>
      <div className="d-flex align-items-center gap-3 mb-3">
        <ImageAvatar
          image={company.logo}
          name={company.name}
          kind="company"
          size="md"
          shape="rounded"
          alt=""
        />
        <span className="fw-semibold text-capitalize">{company.name}</span>
      </div>
      <dl className="row mb-0">
        <dt className="col-sm-3">Nome</dt>
        <dd className="col-sm-9 text-capitalize">{company.name}</dd>
        <dt className="col-sm-3">Timezone</dt>
        <dd className="col-sm-9">{company.timezone}</dd>
      </dl>
    </>
  );
}

const COMPANY_DELETED_LOGIN_MESSAGE =
  "Empresa eliminada com sucesso. A sua sessão foi encerrada.";

function operationRequestStatusLabel(status: OperationRequest["status"]) {
  if (status === "pending") {
    return "Pendente";
  }
  if (status === "approved") {
    return "Aprovado";
  }
  if (status === "rejected") {
    return "Rejeitado";
  }
  return status;
}

export default function CompanyPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((state) => state.auth.user);
  const { canView, canUpdate, canActivate, canDeactivate, canDelete } =
    getCompanyAbilities(user?.role ?? null);

  const [company, setCompanyData] = useState<Company | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [lifecycleLoading, setLifecycleLoading] = useState(false);
  const [deactivateModalOpen, setDeactivateModalOpen] = useState(false);
  const [deactivateModalError, setDeactivateModalError] = useState<
    string | null
  >(null);
  const [reactivateModalOpen, setReactivateModalOpen] = useState(false);
  const [reactivateModalError, setReactivateModalError] = useState<
    string | null
  >(null);
  const [operationRequests, setOperationRequests] = useState<OperationRequest[]>(
    [],
  );
  const [requestReason, setRequestReason] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    if (!copyMessage) {
      return;
    }
    const timeout = window.setTimeout(() => setCopyMessage(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [copyMessage]);

  const publicBookingUrl = company
    ? getPublicBookingUrl(company.id, env.appUrl)
    : "";

  const canEditProfile = Boolean(canUpdate && company?.isActive);

  async function copyPublicBookingUrl() {
    try {
      await navigator.clipboard.writeText(publicBookingUrl);
      setCopyMessage("Link público copiado.");
    } catch {
      setCopyMessage("Não foi possível copiar o link. Copie-o manualmente.");
    }
  }

  const loadCompany = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await companyApi.getCompany();
      const loaded = response.data?.[0] ?? null;
      if (!loaded) {
        setLoadError("Empresa não encontrada.");
        return;
      }
      setCompanyData(loaded);
      dispatch(commitCompanyToStore(loaded));
      if (canActivate) {
        const requests = await companyApi.listOperationRequests(loaded.id);
        setOperationRequests(requests.data ?? []);
      } else {
        setOperationRequests([]);
      }
    } catch (error) {
      const failure = getApiError(error);
      setLoadError(getFriendlyErrorMessage(failure));
    } finally {
      setIsLoading(false);
    }
  }, [canActivate, dispatch]);

  useEffect(() => {
    if (!canView) {
      return;
    }
    void loadCompany();
  }, [canView, loadCompany]);

  function applyCompanyUpdate(updated: Company, successText: string) {
    setSuccessMessage(successText);
    setLifecycleError(null);
    setCompanyData(updated);
    dispatch(commitCompanyToStore(updated));
  }

  function handleSaved(saved: Company) {
    applyCompanyUpdate(saved, "Empresa atualizada com sucesso.");
  }

  function handleLogoChanged(updated: Company) {
    setCompanyData(updated);
    dispatch(commitCompanyToStore(updated));
  }

  function openDeactivateModal() {
    setDeactivateModalError(null);
    setDeactivateModalOpen(true);
  }

  function closeDeactivateModal() {
    if (lifecycleLoading) {
      return;
    }
    setDeactivateModalOpen(false);
    setDeactivateModalError(null);
  }

  async function handleConfirmDeactivate() {
    if (!company) {
      return;
    }

    setDeactivateModalError(null);
    setLifecycleLoading(true);
    try {
      const response = await companyApi.createOperationRequest(company.id, {
        type: "deactivate",
        reason: requestReason.trim() || undefined,
      });
      if (!response.data) {
        setDeactivateModalError("Resposta inválida do servidor.");
        return;
      }
      setSuccessMessage(
        "Pedido de desactivação registado. A empresa continua operacional até à decisão.",
      );
      setRequestReason("");
      setDeactivateModalOpen(false);
      await loadCompany();
    } catch (error) {
      const failure = getApiError(error);
      setDeactivateModalError(getFriendlyErrorMessage(failure));
    } finally {
      setLifecycleLoading(false);
    }
  }

  const showDangerZone = Boolean(company && canDelete && company.isActive);

  function openDeleteModal() {
    setDeleteModalError(null);
    setDeleteModalOpen(true);
  }

  function closeDeleteModal() {
    if (deleteLoading) {
      return;
    }
    setDeleteModalOpen(false);
    setDeleteModalError(null);
  }

  async function handleConfirmDelete() {
    if (!company) {
      return;
    }

    setDeleteModalError(null);
    setDeleteLoading(true);
    try {
      const response = await companyApi.deleteCompany(company.id);
      if (!response?.success) {
        setDeleteModalError("Resposta inválida do servidor.");
        return;
      }

      await completeSessionLogout(dispatch, navigate, {
        loginState: { successMessage: COMPANY_DELETED_LOGIN_MESSAGE },
      });
    } catch (error) {
      const failure = getApiError(error);
      setDeleteModalError(getFriendlyErrorMessage(failure));
    } finally {
      setDeleteLoading(false);
    }
  }

  function openReactivateModal() {
    setReactivateModalError(null);
    setReactivateModalOpen(true);
  }

  function closeReactivateModal() {
    if (lifecycleLoading) {
      return;
    }
    setReactivateModalOpen(false);
    setReactivateModalError(null);
  }

  async function handleConfirmReactivate() {
    if (!company) {
      return;
    }

    setReactivateModalError(null);
    setLifecycleLoading(true);
    try {
      const response = await companyApi.createOperationRequest(company.id, {
        type: "reactivate",
        reason: requestReason.trim() || undefined,
      });
      if (!response.data) {
        setReactivateModalError("Resposta inválida do servidor.");
        return;
      }
      setSuccessMessage(
        "Pedido de reactivação registado. A empresa permanece inactiva até à decisão.",
      );
      setRequestReason("");
      setReactivateModalOpen(false);
      await loadCompany();
    } catch (error) {
      const failure = getApiError(error);
      setReactivateModalError(getFriendlyErrorMessage(failure));
    } finally {
      setLifecycleLoading(false);
    }
  }

  if (!canView) {
    return (
      <section>
        <div className="mb-3">
          <h1 className="h3 mb-0">Empresa</h1>
        </div>
        <div className="alert alert-warning" role="alert">
          Não tem permissão para aceder a esta página.
        </div>
      </section>
    );
  }

  return (
    <section>
      <PageHeader title="Empresa" description="Mantenha os dados e o fuso horário da empresa atualizados." />

      <AutoDismissAlert
        message={successMessage}
        onDismiss={() => setSuccessMessage(null)}
      />
      <AutoDismissAlert
        message={lifecycleError}
        variant="danger"
        onDismiss={() => setLifecycleError(null)}
      />

      {isLoading && <LoadingState label="A carregar empresa…" />}

      {!isLoading && loadError && (
        <ErrorState
          message={loadError}
          onRetry={() => void loadCompany()}
        />
      )}

      {!isLoading && !loadError && company && (
        <>
          <div className="card mb-4">
            <div className="card-header">
              <h2 className="h5 mb-0">Informações da empresa</h2>
            </div>
            <div className="card-body">
              <div className="mb-4">
                <label className="form-label" htmlFor="public-booking-url">
                  Link público de agendamento
                </label>
                <div
                  className="input-group company-public-booking-link"
                  data-testid="company-public-booking-link"
                >
                  <input
                    id="public-booking-url"
                    className="form-control"
                    type="url"
                    value={publicBookingUrl}
                    readOnly
                  />
                  <button
                    type="button"
                    className="btn btn-outline-primary"
                    onClick={() => void copyPublicBookingUrl()}
                  >
                    Copiar link
                  </button>
                  <a
                    className="btn btn-outline-secondary"
                    href={publicBookingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir link
                  </a>
                </div>
                {copyMessage && (
                  <div className="form-text" role="status">
                    {copyMessage}
                  </div>
                )}
                {!company.isActive && (
                  <p className="form-text mb-0" role="note">
                    Enquanto a empresa estiver suspensa, este link não aceita
                    novos agendamentos.
                  </p>
                )}
              </div>

              {canEditProfile ? (
                <CompanyForm
                  company={company}
                  onSaved={handleSaved}
                  onLogoChanged={handleLogoChanged}
                />
              ) : (
                <CompanyReadOnlyProfile company={company} />
              )}
            </div>
          </div>

          <div
            className={`card${!company.isActive && canActivate ? " border border-primary" : ""}`}
          >
            <div className="card-header">
              <h2 className="h5 mb-0">Estado operacional</h2>
            </div>
            <div className="card-body">
              <dl className="row mb-4">
                <dt className="col-sm-3">Estado</dt>
                <dd className="col-sm-9">
                  {company.isActive ? (
                    <span className="badge text-bg-success">Ativa</span>
                  ) : (
                    <span className="badge text-bg-secondary">Inativa</span>
                  )}
                </dd>
              </dl>

              {operationRequests.some((request) => request.status === "pending") && (
                <div className="alert alert-info" role="status">
                  Existe um pedido operacional pendente. A disponibilidade da
                  empresa só muda depois da decisão do administrador global.
                </div>
              )}

              {operationRequests.length > 0 && (
                <ul className="list-unstyled mb-3">
                  {operationRequests.slice(0, 5).map((request) => (
                    <li key={request.id}>
                      {request.type === "deactivate"
                        ? "Desactivação"
                        : "Reactivação"}{" "}
                      — {operationRequestStatusLabel(request.status)}
                    </li>
                  ))}
                </ul>
              )}

              {company.isActive &&
                canDeactivate &&
                !operationRequests.some(
                  (request) =>
                    request.status === "pending" && request.type === "deactivate",
                ) && (
                <>
                  <p className="text-muted">
                    A desactivação operacional não cancela a assinatura. O pedido
                    fica pendente até à decisão do administrador global.
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline-danger"
                    onClick={openDeactivateModal}
                    disabled={lifecycleLoading}
                  >
                    Pedir desactivação
                  </button>
                </>
              )}

              {!company.isActive &&
                canActivate &&
                company.operationalReactivationAllowed !== false &&
                !operationRequests.some(
                  (request) =>
                    request.status === "pending" && request.type === "reactivate",
                ) && (
                <>
                  <h3 className="h6 mb-2">Pedir reactivação</h3>
                  <p className="text-muted">
                    A reactivação operacional só remove este impedimento. Outros
                    bloqueios independentes, quando existirem, mantêm-se.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={openReactivateModal}
                    disabled={lifecycleLoading}
                  >
                    Pedir reactivação
                  </button>
                </>
              )}

              {!company.isActive &&
                canActivate &&
                company.operationalReactivationAllowed === false && (
                <>
                  <h3 className="h6 mb-2">A aguardar a primeira activação</h3>
                  <p className="text-muted mb-0">
                    A empresa fica activa automaticamente quando o e-mail do
                    OWNER estiver confirmado e o registo cumprir as condições
                    de aprovação. Esta activação não pode ser feita
                    manualmente.
                  </p>
                </>
              )}
            </div>
          </div>

          {showDangerZone && (
            <div
              className="card border-danger mt-4 overflow-hidden"
              data-testid="company-danger-zone"
            >
              <div className="card-header bg-danger-subtle">
                <h2 className="h5 mb-0 text-danger-emphasis">Zona perigosa</h2>
              </div>
              <div className="card-body">
                <p className="text-muted">
                  A eliminação é lógica: a empresa deixa de estar disponível no
                  sistema, o agendamento público deixa de funcionar e a sua sessão
                  será encerrada. Esta operação não pode ser revertida pela
                  aplicação.
                </p>
                <button
                  type="button"
                  className="btn btn-outline-danger"
                  onClick={openDeleteModal}
                  disabled={deleteLoading || lifecycleLoading}
                >
                  Eliminar empresa
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <DestructiveConfirmModal
        isOpen={deleteModalOpen}
        title="Eliminar empresa"
        onClose={closeDeleteModal}
        onConfirm={() => void handleConfirmDelete()}
        isSubmitting={deleteLoading}
        errorMessage={deleteModalError}
        confirmLabel="Eliminar"
        submittingLabel="Eliminando..."
        focusCancelOnOpen
        closeOnEscape
      >
        <p>
          Tem certeza que deseja eliminar a empresa{" "}
          <strong className="text-capitalize">{company?.name}</strong>?
        </p>
        <p className="mb-0">
          A empresa será removida logicamente e deixará de estar disponível. O
          acesso autenticado terminará e será redirecionado para o login.
        </p>
      </DestructiveConfirmModal>

      <DestructiveConfirmModal
        isOpen={deactivateModalOpen}
        title="Pedir desactivação"
        onClose={closeDeactivateModal}
        onConfirm={() => void handleConfirmDeactivate()}
        isSubmitting={lifecycleLoading}
        errorMessage={deactivateModalError}
        confirmLabel="Enviar pedido"
        submittingLabel="A enviar..."
        focusCancelOnOpen
        closeOnEscape
      >
        <p>O pedido fica pendente. A empresa continua operacional até à decisão.</p>
        <label className="form-label" htmlFor="operation-request-reason">
          Motivo (opcional)
        </label>
        <textarea
          id="operation-request-reason"
          className="form-control"
          value={requestReason}
          onChange={(event) => setRequestReason(event.target.value)}
        />
      </DestructiveConfirmModal>

      <DestructiveConfirmModal
        isOpen={reactivateModalOpen}
        title="Pedir reactivação"
        onClose={closeReactivateModal}
        onConfirm={() => void handleConfirmReactivate()}
        isSubmitting={lifecycleLoading}
        errorMessage={reactivateModalError}
        confirmLabel="Enviar pedido"
        submittingLabel="A enviar..."
        focusCancelOnOpen
        closeOnEscape
      >
        <p>
          O pedido fica pendente. A empresa permanece inactiva até à decisão do
          administrador global.
        </p>
        <label className="form-label" htmlFor="reactivation-request-reason">
          Motivo (opcional)
        </label>
        <textarea
          id="reactivation-request-reason"
          className="form-control"
          value={requestReason}
          onChange={(event) => setRequestReason(event.target.value)}
        />
      </DestructiveConfirmModal>
    </section>
  );
}
