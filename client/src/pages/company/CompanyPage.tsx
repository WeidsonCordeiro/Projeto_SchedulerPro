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
import type {
  Company,
  CompanyAccessStatus,
  CompanyBilling,
  CompanyPayment,
  OperationRequest,
  ReentryRequest,
} from "../../types/company";
import AutoDismissAlert from "../../components/common/AutoDismissAlert";
import PageHeader from "../../components/common/PageHeader";
import ErrorState from "../../components/common/ErrorState";
import LoadingState from "../../components/common/LoadingState";
import ImageAvatar from "../../components/common/ImageAvatar";
import { env } from "../../config/env";
import { getPublicBookingUrl } from "../../config/publicBookingUrl";

const ACCESS_REASON_LABELS: Record<string, string> = {
  LEGACY_COMMERCIAL_DATA_MISSING: "dados comerciais em falta",
  REGISTRATION_PENDING: "registo pendente de aprovação",
  REGISTRATION_REJECTED: "registo rejeitado",
  ADMIN_SUSPENSION: "suspensão administrativa",
  OPERATIONAL_DEACTIVATION: "desactivação operacional",
  SUBSCRIPTION_CANCELLED: "cancelamento comercial",
  TRIAL_EXPIRED: "teste expirado",
  FINANCIAL_SUSPENSION: "suspensão financeira",
  NO_ACTIVE_ENTITLEMENT: "sem direito comercial vigente",
};

function accessReasonLabel(reason: string | null): string {
  if (!reason) {
    return "";
  }
  return ACCESS_REASON_LABELS[reason] ?? reason;
}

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

function formatCommercialAmount(
  amount: number | null | undefined,
  currency: string | null | undefined,
) {
  if (amount == null || !currency) {
    return "—";
  }
  return new Intl.NumberFormat(currency === "BRL" ? "pt-BR" : "pt-PT", {
    style: "currency",
    currency,
  }).format(amount);
}

function formatCommercialDate(value: string | null | undefined) {
  if (!value) {
    return "—";
  }
  return new Date(value).toLocaleString("pt-PT");
}

function subscriptionStatusLabel(status: string | null | undefined) {
  if (status === "trialing") {
    return "Período experimental";
  }
  if (status === "active") {
    return "Activa";
  }
  if (status === "past_due") {
    return "Em atraso";
  }
  if (status === "cancelled") {
    return "Cancelada";
  }
  return status || "—";
}

function paymentStatusLabel(status: CompanyPayment["status"]) {
  if (status === "submitted") {
    return "Submetido";
  }
  if (status === "confirmed") {
    return "Confirmado";
  }
  if (status === "rejected") {
    return "Rejeitado";
  }
  return status;
}

function paymentMethodLabel(method: string) {
  if (method === "pix") {
    return "Pix";
  }
  if (method === "mbway") {
    return "MB WAY";
  }
  if (method === "bank_transfer") {
    return "Transferência bancária";
  }
  return method;
}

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
  const {
    canView,
    canUpdate,
    canActivate,
    canDeactivate,
    canDelete,
    canManageBilling,
  } = getCompanyAbilities(user?.role ?? null);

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
  const [accessStatus, setAccessStatus] = useState<CompanyAccessStatus | null>(
    null,
  );
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessLoading, setAccessLoading] = useState(false);
  const [billing, setBilling] = useState<CompanyBilling | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [reentryRequests, setReentryRequests] = useState<ReentryRequest[]>([]);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelModalError, setCancelModalError] = useState<string | null>(null);
  const [reentryModalOpen, setReentryModalOpen] = useState(false);
  const [reentryModalError, setReentryModalError] = useState<string | null>(
    null,
  );
  const [commercialActionLoading, setCommercialActionLoading] = useState(false);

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
      if (canManageBilling) {
        try {
          const commercial = await companyApi.getBilling(loaded.id);
          setBilling(commercial.data ?? null);
          setBillingError(null);
          const reentries = await companyApi.listReentry(loaded.id);
          setReentryRequests(reentries.data ?? []);
        } catch (error) {
          setBilling(null);
          setBillingError(getFriendlyErrorMessage(getApiError(error)));
        }
        setAccessLoading(true);
        try {
          const access = await companyApi.getAccess(loaded.id);
          setAccessStatus(access.data ?? null);
          setAccessError(null);
        } catch (error) {
          setAccessStatus(null);
          setAccessError(getFriendlyErrorMessage(getApiError(error)));
        } finally {
          setAccessLoading(false);
        }
      } else {
        setBilling(null);
        setBillingError(null);
        setReentryRequests([]);
        setAccessStatus(null);
        setAccessError(null);
        setAccessLoading(false);
      }
    } catch (error) {
      const failure = getApiError(error);
      setLoadError(getFriendlyErrorMessage(failure));
    } finally {
      setIsLoading(false);
    }
  }, [canActivate, canManageBilling, dispatch]);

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

  async function handleCancelSubscription() {
    if (!company) {
      return;
    }
    setCommercialActionLoading(true);
    setCancelModalError(null);
    try {
      await companyApi.cancelSubscription(company.id);
      setSuccessMessage(
        "Cancelamento comercial registado. A desactivação operacional continua independente.",
      );
      setCancelModalOpen(false);
      await loadCompany();
    } catch (error) {
      setCancelModalError(getFriendlyErrorMessage(getApiError(error)));
    } finally {
      setCommercialActionLoading(false);
    }
  }

  async function handleRequestReentry() {
    if (!company) {
      return;
    }
    setCommercialActionLoading(true);
    setReentryModalError(null);
    try {
      await companyApi.requestReentry(company.id);
      setSuccessMessage(
        "Pedido de reentrada registado. Aguarda decisão do administrador global.",
      );
      setReentryModalOpen(false);
      await loadCompany();
    } catch (error) {
      setReentryModalError(getFriendlyErrorMessage(getApiError(error)));
    } finally {
      setCommercialActionLoading(false);
    }
  }

  async function handleSubmitPayment() {
    if (!company || !paymentMethod) {
      return;
    }
    setPaymentSubmitting(true);
    setBillingError(null);
    try {
      await companyApi.submitPayment(company.id, {
        method: paymentMethod,
        reference: paymentReference.trim() || undefined,
        idempotencyKey: `pay-${company.id}-${Date.now()}`,
      });
      setSuccessMessage(
        "Pagamento submetido. Aguarda confirmação do administrador global.",
      );
      setPaymentReference("");
      await loadCompany();
    } catch (error) {
      setBillingError(getFriendlyErrorMessage(getApiError(error)));
    } finally {
      setPaymentSubmitting(false);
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
          {canManageBilling && (
            <div className="card mb-4">
              <div className="card-header">
                <h2 className="h5 mb-0">Autorização da empresa</h2>
              </div>
              <div className="card-body">
                {accessLoading && (
                  <p className="mb-0">A consultar a autorização da empresa...</p>
                )}
                {!accessLoading && accessError && (
                  <ErrorState
                    message={accessError}
                    onRetry={() => void loadCompany()}
                  />
                )}
                {!accessLoading && !accessError && accessStatus && (
                  <>
                    <p className="mb-2">
                      Operação interna:{" "}
                      {accessStatus.operationalAllowed
                        ? "autorizada"
                        : "bloqueada"}
                      .
                    </p>
                    {accessStatus.reason && (
                      <p className="mb-2">
                        Motivo principal: {accessReasonLabel(accessStatus.reason)}.
                      </p>
                    )}
                    {accessStatus.reasons.length > 0 && (
                      <p className="mb-2">
                        Bloqueios activos:{" "}
                        {accessStatus.reasons.map(accessReasonLabel).join(", ")}.
                      </p>
                    )}
                    {!accessStatus.operationalAllowed && (
                      <p className="mb-0">
                        Pode consultar a assinatura e submeter um pagamento para
                        regularizar a situação financeira. Outros bloqueios, como
                        suspensão administrativa ou desactivação operacional,
                        mantêm-se até à decisão correspondente.
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {canManageBilling && (
            <div className="card mb-4">
              <div className="card-header">
                <h2 className="h5 mb-0">Assinatura e pagamentos</h2>
              </div>
              <div className="card-body">
                {billingError && (
                  <div className="alert alert-warning" role="alert">
                    {billingError}
                  </div>
                )}
                {billing && (
                  <>
                    <dl className="row">
                      <dt className="col-sm-4">Estado da assinatura</dt>
                      <dd className="col-sm-8">
                        {subscriptionStatusLabel(billing.subscription.status)}
                      </dd>
                      <dt className="col-sm-4">Fim do período experimental</dt>
                      <dd className="col-sm-8">
                        {formatCommercialDate(billing.subscription.trialEndsAt)}
                      </dd>
                      <dt className="col-sm-4">Preço</dt>
                      <dd className="col-sm-8">
                        {billing.subscription.agreedAmount != null
                          ? `${formatCommercialAmount(
                              billing.subscription.agreedAmount,
                              billing.currency,
                            )} (${
                              billing.subscription.priceKind === "founder"
                                ? "fundador"
                                : "standard"
                            })`
                          : billing.proposal
                            ? `Proposta: fundador ${formatCommercialAmount(
                                billing.proposal.founderAmount,
                                billing.proposal.currency,
                              )} / standard ${formatCommercialAmount(
                                billing.proposal.standardAmount,
                                billing.proposal.currency,
                              )}`
                            : "—"}
                      </dd>
                      <dt className="col-sm-4">Moeda</dt>
                      <dd className="col-sm-8">{billing.currency ?? "—"}</dd>
                      <dt className="col-sm-4">Período pago</dt>
                      <dd className="col-sm-8">
                        {formatCommercialDate(
                          billing.subscription.currentPeriodStart,
                        )}{" "}
                        —{" "}
                        {formatCommercialDate(
                          billing.subscription.currentPeriodEnd,
                        )}
                      </dd>
                      <dt className="col-sm-4">Vencimento</dt>
                      <dd className="col-sm-8">
                        {formatCommercialDate(
                          billing.subscription.currentPeriodEnd ??
                            billing.subscription.trialEndsAt,
                        )}
                      </dd>
                      <dt className="col-sm-4">Cancelamento efectivo</dt>
                      <dd className="col-sm-8">
                        {formatCommercialDate(
                          billing.subscription.cancelEffectiveAt,
                        )}
                      </dd>
                    </dl>

                    <h3 className="h6">Histórico de pagamentos</h3>
                    {billing.payments.length === 0 ? (
                      <p className="text-muted">Ainda não há pagamentos.</p>
                    ) : (
                      <div className="table-responsive mb-3">
                        <table className="table align-middle">
                          <thead>
                            <tr>
                              <th>Estado</th>
                              <th>Método</th>
                              <th>Valor</th>
                              <th>Submetido</th>
                              <th>Período</th>
                            </tr>
                          </thead>
                          <tbody>
                            {billing.payments.map((payment) => (
                              <tr key={payment.id}>
                                <td>{paymentStatusLabel(payment.status)}</td>
                                <td>{paymentMethodLabel(payment.method)}</td>
                                <td>
                                  {formatCommercialAmount(
                                    payment.amount,
                                    payment.currency,
                                  )}
                                </td>
                                <td>
                                  {formatCommercialDate(payment.submittedAt)}
                                </td>
                                <td>
                                  {payment.status === "confirmed"
                                    ? `${formatCommercialDate(
                                        payment.periodStart,
                                      )} — ${formatCommercialDate(
                                        payment.periodEnd,
                                      )}`
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {billing.subscription.status !== "cancelled" &&
                      !billing.subscription.cancelEffectiveAt && (
                    <form
                      className="row g-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void handleSubmitPayment();
                      }}
                    >
                      <div className="col-md-4">
                        <label className="form-label" htmlFor="payment-method">
                          Método
                        </label>
                        <select
                          id="payment-method"
                          className="form-select"
                          value={paymentMethod}
                          onChange={(event) =>
                            setPaymentMethod(event.target.value)
                          }
                          required
                        >
                          <option value="">Seleccione</option>
                          {billing.country === "BR" ? (
                            <option value="pix">Pix</option>
                          ) : (
                            <>
                              <option value="mbway">MB WAY</option>
                              <option value="bank_transfer">
                                Transferência bancária
                              </option>
                            </>
                          )}
                        </select>
                      </div>
                      <div className="col-md-5">
                        <label
                          className="form-label"
                          htmlFor="payment-reference"
                        >
                          Referência ou comprovativo
                        </label>
                        <input
                          id="payment-reference"
                          className="form-control"
                          value={paymentReference}
                          onChange={(event) =>
                            setPaymentReference(event.target.value)
                          }
                          maxLength={200}
                        />
                      </div>
                      <div className="col-md-3 d-flex align-items-end">
                        <button
                          type="submit"
                          className="btn btn-primary w-100"
                          disabled={paymentSubmitting}
                        >
                          {paymentSubmitting
                            ? "A submeter..."
                            : "Submeter pagamento"}
                        </button>
                      </div>
                    <p className="form-text mb-0">
                      O pagamento fica submetido até à confirmação do
                      administrador global. O valor e a moeda são definidos pelo
                      sistema.
                    </p>
                    </form>
                    )}

                    <div className="mt-3">
                      <p className="text-muted">
                        O cancelamento comercial não é a desactivação
                        operacional. Os dados da empresa são preservados.
                      </p>
                      {billing.subscription.status !== "cancelled" &&
                        !billing.subscription.cancelEffectiveAt && (
                          <button
                            type="button"
                            className="btn btn-outline-danger me-2"
                            onClick={() => setCancelModalOpen(true)}
                          >
                            Pedir cancelamento comercial
                          </button>
                        )}
                      {billing.subscription.status === "cancelled" &&
                        !reentryRequests.some(
                          (request) => request.status === "pending",
                        ) && (
                          <button
                            type="button"
                            className="btn btn-outline-primary"
                            onClick={() => setReentryModalOpen(true)}
                          >
                            Pedir reentrada
                          </button>
                        )}
                      {reentryRequests[0] && (
                        <p className="mt-2 mb-0">
                          Pedido de reentrada: {reentryRequests[0].status}.
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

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

      <DestructiveConfirmModal
        isOpen={cancelModalOpen}
        title="Pedir cancelamento comercial"
        onClose={() => setCancelModalOpen(false)}
        onConfirm={() => void handleCancelSubscription()}
        isSubmitting={commercialActionLoading}
        errorMessage={cancelModalError}
        confirmLabel="Confirmar cancelamento"
        submittingLabel="A enviar..."
        focusCancelOnOpen
        closeOnEscape
      >
        <p>
          O cancelamento comercial não desactiva a empresa nem apaga dados. Se
          existir período pago vigente, o efeito ocorre no fim desse período.
        </p>
      </DestructiveConfirmModal>

      <DestructiveConfirmModal
        isOpen={reentryModalOpen}
        title="Pedir reentrada"
        onClose={() => setReentryModalOpen(false)}
        onConfirm={() => void handleRequestReentry()}
        isSubmitting={commercialActionLoading}
        errorMessage={reentryModalError}
        confirmLabel="Enviar pedido"
        submittingLabel="A enviar..."
        focusCancelOnOpen
        closeOnEscape
      >
        <p>
          A reentrada mantém a mesma empresa e exige nova aprovação
          administrativa. Não é um novo registo e não concede período
          experimental.
        </p>
      </DestructiveConfirmModal>
    </section>
  );
}
