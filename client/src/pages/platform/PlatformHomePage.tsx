import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import platformApi, {
  type PlatformAdministratorSession,
  type PlatformFounderCounter,
  type PlatformOperationRequest,
  type PlatformPayment,
  type PlatformPriceBook,
  type PlatformRegistration,
  type PlatformSubscription,
} from "../../api/endpoints/platform.api";
import { getApiError, getFriendlyErrorMessage } from "../../api/errors";

function displayOrDash(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "—";
}

const ACCESS_REASON_LABELS: Record<string, string> = {
  COMPANY_NOT_FOUND: "empresa inexistente ou eliminada",
  LEGACY_COMMERCIAL_DATA_MISSING: "dados comerciais em falta",
  REGISTRATION_PENDING: "registo pendente de aprovação",
  REGISTRATION_REJECTED: "registo rejeitado",
  EMAIL_NOT_VERIFIED: "e-mail por confirmar",
  USER_INACTIVE: "utilizador inactivo",
  USER_SUSPENDED_BY_COMPANY: "utilizador suspenso pela desactivação da empresa",
  ADMIN_SUSPENSION: "suspensão administrativa",
  OPERATIONAL_DEACTIVATION: "desactivação operacional",
  SUBSCRIPTION_CANCELLED: "cancelamento comercial",
  TRIAL_EXPIRED: "teste expirado",
  FINANCIAL_SUSPENSION: "suspensão financeira",
  NO_ACTIVE_ENTITLEMENT: "sem direito comercial vigente",
};

function accessReasonLabel(reason: string | null | undefined) {
  if (!reason) {
    return "sem motivo";
  }
  return ACCESS_REASON_LABELS[reason] ?? reason;
}

function subscriptionStatusLabel(status: string | null | undefined) {
  if (!status) {
    return "—";
  }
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
  return status;
}

export default function PlatformHomePage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<PlatformAdministratorSession | null>(null);
  const [registrations, setRegistrations] = useState<PlatformRegistration[]>([]);
  const [operationRequests, setOperationRequests] = useState<
    PlatformOperationRequest[]
  >([]);
  const [decisionReason, setDecisionReason] = useState<Record<string, string>>(
    {},
  );
  const [requireCompanyApproval, setRequireCompanyApproval] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [extensionDays, setExtensionDays] = useState<Record<string, string>>({});
  const [extensionReason, setExtensionReason] = useState<Record<string, string>>(
    {},
  );
  const [priceBook, setPriceBook] = useState<PlatformPriceBook[]>([]);
  const [priceHistory, setPriceHistory] = useState<PlatformPriceBook[]>([]);
  const [payments, setPayments] = useState<PlatformPayment[]>([]);
  const [subscriptions, setSubscriptions] = useState<PlatformSubscription[]>(
    [],
  );
  const [founderCounter, setFounderCounter] =
    useState<PlatformFounderCounter | null>(null);
  const [priceReason, setPriceReason] = useState<Record<string, string>>({});
  const [priceFounder, setPriceFounder] = useState<Record<string, string>>({});
  const [priceStandard, setPriceStandard] = useState<Record<string, string>>(
    {},
  );
  const [accessCompanyId, setAccessCompanyId] = useState("");
  const [accessReason, setAccessReason] = useState("");
  const [exceptionDays, setExceptionDays] = useState("7");
  const [accessSummary, setAccessSummary] = useState<string | null>(null);
  const [suspensionHistory, setSuspensionHistory] = useState<
    Array<{
      id: string;
      reason: string;
      startedAt: string;
      endedAt: string | null;
      active: boolean;
    }>
  >([]);
  const [exceptionHistory, setExceptionHistory] = useState<
    Array<{
      id: string;
      reason: string;
      startsAt: string;
      expiresAt: string;
      valid: boolean;
    }>
  >([]);
  const [registerCompanyId, setRegisterCompanyId] = useState("");
  const [registerMethod, setRegisterMethod] = useState("mbway");
  const [registerReference, setRegisterReference] = useState("");
  const [reentries, setReentries] = useState<
    Array<{
      id: string;
      companyName: string | null;
      country: string | null;
      status: string;
    }>
  >([]);
  const [reentryReason, setReentryReason] = useState<Record<string, string>>({});

  async function loadDashboard() {
    setIsLoading(true);
    setLoadError(null);
    try {
      const session = await platformApi.me();
      const administrator = session.data ?? null;
      if (administrator) {
        setAdmin(administrator);
      }

      const canReadQueue = Boolean(
        administrator?.permissions.includes("PLATFORM_COMPANY_READ"),
      );
      const canReadSettings = Boolean(
        administrator?.permissions.includes("PLATFORM_SETTINGS"),
      );
      const canReviewOperations = Boolean(
        administrator?.permissions.includes("PLATFORM_OPERATION_REQUEST_REVIEW"),
      );
      const canReadPrices = Boolean(
        administrator?.permissions.includes("PLATFORM_PRICE_READ"),
      );
      const canReadPayments = Boolean(
        administrator?.permissions.includes("PLATFORM_PAYMENT_READ"),
      );
      const canReadSubscriptions = Boolean(
        administrator?.permissions.includes("PLATFORM_SUBSCRIPTION_READ"),
      );
      const canReadFounder = Boolean(
        administrator?.permissions.includes("PLATFORM_FOUNDER_READ"),
      );
      const canReviewReentry = Boolean(
        administrator?.permissions.includes("PLATFORM_REENTRY_REVIEW"),
      );

      const [
        settings,
        queue,
        operations,
        prices,
        history,
        pendingPayments,
        commercialSubscriptions,
        founder,
        pendingReentries,
      ] = await Promise.all([
        canReadSettings ? platformApi.settings() : Promise.resolve(null),
        canReadQueue ? platformApi.listRegistrations() : Promise.resolve(null),
        canReviewOperations
          ? platformApi.listOperationRequests("pending")
          : Promise.resolve(null),
        canReadPrices ? platformApi.listPriceBook() : Promise.resolve(null),
        canReadPrices
          ? platformApi.listPriceBookHistory()
          : Promise.resolve(null),
        canReadPayments
          ? platformApi.listPayments("submitted")
          : Promise.resolve(null),
        canReadSubscriptions
          ? platformApi.listSubscriptions()
          : Promise.resolve(null),
        canReadFounder ? platformApi.getFounderCounter() : Promise.resolve(null),
        canReviewReentry ? platformApi.listReentries() : Promise.resolve(null),
      ]);

      if (settings?.data) {
        setRequireCompanyApproval(settings.data.requireCompanyApproval);
      }
      setRegistrations(queue?.data ?? []);
      setOperationRequests(operations?.data ?? []);
      setPriceBook(prices?.data ?? []);
      setPriceHistory(history?.data ?? []);
      setPayments(pendingPayments?.data ?? []);
      setSubscriptions(commercialSubscriptions?.data ?? []);
      setFounderCounter(founder?.data ?? null);
      setReentries(pendingReentries?.data ?? []);
    } catch (error) {
      const failure = getApiError(error);
      if (failure.status === 401) {
        navigate("/platform/login", { replace: true });
        return;
      }
      setLoadError(getFriendlyErrorMessage(failure));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadDashboard();
  }, [navigate]);

  async function handleLogout() {
    await platformApi.logout();
    navigate("/platform/login", { replace: true });
  }

  async function runAction(action: () => Promise<unknown>) {
    setErrorMessage(null);
    try {
      await action();
      await loadDashboard();
    } catch (error) {
      setErrorMessage(getFriendlyErrorMessage(getApiError(error)));
    }
  }

  async function loadAccessPanel(companyId: string) {
    const [response, suspensions, exceptions] = await Promise.all([
      platformApi.getCompanyAccess(companyId),
      platformApi.listAdminSuspensions(companyId),
      platformApi.listFinancialExceptions(companyId),
    ]);
    const decision = response.data as {
      allowed?: boolean;
      reason?: string | null;
      reasons?: string[];
    };
    setSuspensionHistory(suspensions.data ?? []);
    setExceptionHistory(exceptions.data ?? []);
    setAccessSummary(
      decision.allowed
        ? "Operação autorizada."
        : `Bloqueada: ${accessReasonLabel(decision.reason)}. ${(decision.reasons ?? [])
            .map((reason) => accessReasonLabel(reason))
            .join(", ")}`,
    );
  }

  async function handleSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(() =>
      platformApi.updateSettings({ requireCompanyApproval }),
    );
  }

  if (isLoading && !admin) {
    return <p className="p-4">A carregar a sessão administrativa...</p>;
  }

  if (!admin) {
    return (
      <div className="container py-5">
        <div className="alert alert-danger" role="alert">
          {loadError ?? "Não foi possível carregar o painel administrativo."}
        </div>
        <button
          type="button"
          className="btn btn-outline-primary"
          onClick={() => void loadDashboard()}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  const canReview = admin.permissions.includes("PLATFORM_REGISTRATION_REVIEW");
  const canExtend = admin.permissions.includes("PLATFORM_TRIAL_EXTEND");
  const canSettings = admin.permissions.includes("PLATFORM_SETTINGS");
  const canReviewOperations = admin.permissions.includes(
    "PLATFORM_OPERATION_REQUEST_REVIEW",
  );
  const canReadPrices = admin.permissions.includes("PLATFORM_PRICE_READ");
  const canUpdatePrices = admin.permissions.includes("PLATFORM_PRICE_UPDATE");
  const canReadPayments = admin.permissions.includes("PLATFORM_PAYMENT_READ");
  const canRecordPayments = admin.permissions.includes("PLATFORM_PAYMENT_RECORD");
  const canReadSubscriptions = admin.permissions.includes(
    "PLATFORM_SUBSCRIPTION_READ",
  );
  const canReadFounder = admin.permissions.includes("PLATFORM_FOUNDER_READ");
  const canReadCompany = admin.permissions.includes("PLATFORM_COMPANY_READ");
  const canSuspend = admin.permissions.includes("PLATFORM_COMPANY_SUSPEND");
  const canLiftSuspension = admin.permissions.includes(
    "PLATFORM_COMPANY_REACTIVATE",
  );
  const canReviewReentry = admin.permissions.includes("PLATFORM_REENTRY_REVIEW");
  const canGrantException = admin.permissions.includes(
    "PLATFORM_FINANCIAL_EXCEPTION",
  );

  function paymentStatusLabel(status: PlatformPayment["status"]) {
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

  return (
    <div className="container py-5">
      <div className="d-flex justify-content-between align-items-start gap-3 mb-4">
        <div>
          <h1 className="h3 mb-1">Plataforma SchedulerPro</h1>
          <p className="mb-0">Sessão administrativa de {admin.email}.</p>
        </div>
        <button
          type="button"
          className="btn btn-outline-secondary"
          onClick={handleLogout}
        >
          Terminar sessão
        </button>
      </div>

      {loadError && (
        <div className="alert alert-danger" role="alert">
          {loadError}
          <div className="mt-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={() => void loadDashboard()}
            >
              Tentar novamente
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="alert alert-danger" role="alert">
          {errorMessage}
        </div>
      )}

      {canSettings && (
        <form className="card card-body mb-4" onSubmit={handleSettings}>
          <h2 className="h5">Aprovação de novos registos</h2>
          <div className="form-check mb-3">
            <input
              id="require-company-approval"
              className="form-check-input"
              type="checkbox"
              checked={requireCompanyApproval}
              onChange={(event) =>
                setRequireCompanyApproval(event.target.checked)
              }
            />
            <label
              className="form-check-label"
              htmlFor="require-company-approval"
            >
              Exigir aprovação administrativa nos novos registos
            </label>
          </div>
          <button type="submit" className="btn btn-primary">
            Guardar configuração
          </button>
        </form>
      )}

      {canReviewOperations && (
        <>
          <h2 className="h5 mb-3">Pedidos operacionais pendentes</h2>
          {operationRequests.length === 0 ? (
            <p>Não há pedidos operacionais pendentes.</p>
          ) : (
            <div className="table-responsive mb-4">
              <table className="table align-middle">
                <thead>
                  <tr>
                    <th>Empresa</th>
                    <th>Tipo</th>
                    <th>Motivo</th>
                    <th>Data</th>
                    <th>OWNER</th>
                    <th>Estado actual</th>
                    <th>Assinatura</th>
                    <th>Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {operationRequests.map((request) => (
                    <tr key={request.id}>
                      <td>{request.company?.name ?? request.companyId}</td>
                      <td>
                        {request.type === "deactivate"
                          ? "Desactivação"
                          : "Reactivação"}
                      </td>
                      <td>{displayOrDash(request.reason)}</td>
                      <td>{new Date(request.createdAt).toLocaleString("pt-PT")}</td>
                      <td>{request.owner?.email ?? "—"}</td>
                      <td>
                        {request.company?.isActive ? "Operacional" : "Inactiva"}
                      </td>
                      <td>{subscriptionStatusLabel(request.subscriptionStatus)}</td>
                      <td>
                        <div className="d-flex flex-column gap-2">
                          <input
                            className="form-control form-control-sm"
                            placeholder="Observação"
                            maxLength={500}
                            value={decisionReason[request.id] ?? ""}
                            onChange={(event) =>
                              setDecisionReason((current) => ({
                                ...current,
                                [request.id]: event.target.value,
                              }))
                            }
                          />
                          <div className="d-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-success"
                              onClick={() =>
                                runAction(() =>
                                  platformApi.approveOperationRequest(
                                    request.id,
                                    decisionReason[request.id],
                                  ),
                                )
                              }
                            >
                              Aprovar
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger"
                              onClick={() =>
                                runAction(() =>
                                  platformApi.rejectOperationRequest(
                                    request.id,
                                    decisionReason[request.id],
                                  ),
                                )
                              }
                            >
                              Rejeitar
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      <h2 className="h5 mb-3">Registos de empresas</h2>
      {registrations.length === 0 ? (
        <p>Não há registos comerciais para mostrar.</p>
      ) : (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>Empresa</th>
                <th>País</th>
                <th>Aprovação</th>
                <th>OWNER</th>
                <th>Teste</th>
                <th>Acções</th>
              </tr>
            </thead>
            <tbody>
              {registrations.map((registration) => (
                <tr key={registration.id}>
                  <td>{registration.name}</td>
                  <td>{registration.country}</td>
                  <td>{registration.approvalStatus}</td>
                  <td>
                    {registration.owner
                      ? `${registration.owner.email}${
                          registration.owner.emailVerified
                            ? ""
                            : " (e-mail por confirmar)"
                        }`
                      : "—"}
                  </td>
                  <td>
                    {registration.trialStartedAt
                      ? `Iniciado até ${registration.trialEndsAt}`
                      : "Ainda não começou"}
                  </td>
                  <td>
                    <div className="d-flex flex-column gap-2">
                      {canReview && registration.approvalStatus === "pending" && (
                        <div className="d-flex gap-2">
                          <button
                            type="button"
                            className="btn btn-sm btn-success"
                            onClick={() =>
                              runAction(() =>
                                platformApi.approveRegistration(registration.id),
                              )
                            }
                          >
                            Aprovar
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            onClick={() =>
                              runAction(() =>
                                platformApi.rejectRegistration(registration.id),
                              )
                            }
                          >
                            Rejeitar
                          </button>
                        </div>
                      )}
                      {canReview &&
                        registration.approvalStatus === "rejected" && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={() =>
                              runAction(() =>
                                platformApi.reconsiderRegistration(
                                  registration.id,
                                ),
                              )
                            }
                          >
                            Reconsiderar
                          </button>
                        )}
                      {canExtend && registration.trialStartedAt && (
                        <form
                          className="d-flex flex-wrap gap-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            runAction(() =>
                              platformApi.extendTrial(registration.id, {
                                days: Number(extensionDays[registration.id] ?? 0),
                                reason: extensionReason[registration.id] ?? "",
                              }),
                            );
                          }}
                        >
                          <input
                            className="form-control form-control-sm"
                            style={{ width: 80 }}
                            type="number"
                            min={1}
                            max={15}
                            placeholder="Dias"
                            value={extensionDays[registration.id] ?? ""}
                            onChange={(event) =>
                              setExtensionDays((current) => ({
                                ...current,
                                [registration.id]: event.target.value,
                              }))
                            }
                          />
                          <input
                            className="form-control form-control-sm"
                            style={{ minWidth: 160 }}
                            placeholder="Motivo"
                            value={extensionReason[registration.id] ?? ""}
                            onChange={(event) =>
                              setExtensionReason((current) => ({
                                ...current,
                                [registration.id]: event.target.value,
                              }))
                            }
                          />
                          <button
                            type="submit"
                            className="btn btn-sm btn-outline-secondary"
                          >
                            Estender teste
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canReadFounder && founderCounter && (
        <div className="card mb-4">
          <div className="card-header">
            <h2 className="h5 mb-0">Vagas de fundador</h2>
          </div>
          <div className="card-body">
            <p className="mb-0">
              Usadas: {founderCounter.usedSlots} de {founderCounter.maxSlots}.
              Restantes: {founderCounter.remainingSlots}.
            </p>
          </div>
        </div>
      )}

      {canReadPrices && (
        <div className="card mb-4">
          <div className="card-header">
            <h2 className="h5 mb-0">Tabela de preços</h2>
          </div>
          <div className="card-body">
            {priceBook.length === 0 ? (
              <p className="mb-0">Não há preços activos para mostrar.</p>
            ) : (
              <div className="table-responsive">
                <table className="table align-middle">
                  <thead>
                    <tr>
                      <th>País</th>
                      <th>Moeda</th>
                      <th>Fundador</th>
                      <th>Standard</th>
                      {canUpdatePrices && <th>Alterar</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {priceBook.map((price) => (
                      <tr key={price.id}>
                        <td>{price.country}</td>
                        <td>{price.currency}</td>
                        <td>{price.founderAmount}</td>
                        <td>{price.standardAmount}</td>
                        {canUpdatePrices && (
                          <td>
                            <form
                              className="d-flex flex-wrap gap-2"
                              onSubmit={(event) => {
                                event.preventDefault();
                                void runAction(() =>
                                  platformApi.updatePriceBook({
                                    country: price.country,
                                    founderAmount: Number(
                                      priceFounder[price.country] ??
                                        price.founderAmount,
                                    ),
                                    standardAmount: Number(
                                      priceStandard[price.country] ??
                                        price.standardAmount,
                                    ),
                                    reason:
                                      priceReason[price.country]?.trim() ||
                                      "Actualização da tabela de preços.",
                                  }),
                                );
                              }}
                            >
                              <input
                                className="form-control form-control-sm"
                                style={{ width: 90 }}
                                value={
                                  priceFounder[price.country] ??
                                  String(price.founderAmount)
                                }
                                onChange={(event) =>
                                  setPriceFounder((current) => ({
                                    ...current,
                                    [price.country]: event.target.value,
                                  }))
                                }
                              />
                              <input
                                className="form-control form-control-sm"
                                style={{ width: 90 }}
                                value={
                                  priceStandard[price.country] ??
                                  String(price.standardAmount)
                                }
                                onChange={(event) =>
                                  setPriceStandard((current) => ({
                                    ...current,
                                    [price.country]: event.target.value,
                                  }))
                                }
                              />
                              <input
                                className="form-control form-control-sm"
                                placeholder="Motivo"
                                value={priceReason[price.country] ?? ""}
                                onChange={(event) =>
                                  setPriceReason((current) => ({
                                    ...current,
                                    [price.country]: event.target.value,
                                  }))
                                }
                              />
                              <button
                                type="submit"
                                className="btn btn-sm btn-outline-primary"
                              >
                                Guardar
                              </button>
                            </form>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {priceHistory.length > 0 && (
              <>
                <h3 className="h6 mt-4">Histórico da tabela</h3>
                <div className="table-responsive">
                  <table className="table align-middle">
                    <thead>
                      <tr>
                        <th>País</th>
                        <th>Moeda</th>
                        <th>Fundador</th>
                        <th>Standard</th>
                        <th>Estado</th>
                        <th>Motivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priceHistory.map((price) => (
                        <tr key={price.id}>
                          <td>{price.country}</td>
                          <td>{price.currency}</td>
                          <td>{price.founderAmount}</td>
                          <td>{price.standardAmount}</td>
                          <td>{price.active ? "Activa" : "Substituída"}</td>
                          <td>{displayOrDash(price.reason)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {canReadPayments && (
        <div className="card mb-4">
          <div className="card-header">
            <h2 className="h5 mb-0">Pagamentos pendentes</h2>
          </div>
          <div className="card-body">
            {payments.length === 0 ? (
              <p className="mb-0">Não há pagamentos submetidos.</p>
            ) : (
              <div className="table-responsive">
                <table className="table align-middle">
                  <thead>
                    <tr>
                      <th>Empresa</th>
                      <th>Método</th>
                      <th>Valor</th>
                      <th>Estado</th>
                      <th>Referência</th>
                      {canRecordPayments && <th>Acções</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((payment) => (
                      <tr key={payment.id}>
                        <td>{payment.companyId}</td>
                        <td>{payment.method}</td>
                        <td>
                          {payment.amount} {payment.currency}
                        </td>
                        <td>{paymentStatusLabel(payment.status)}</td>
                        <td>{displayOrDash(payment.reference)}</td>
                        {canRecordPayments && (
                          <td>
                            <div className="d-flex gap-2">
                              <button
                                type="button"
                                className="btn btn-sm btn-success"
                                onClick={() =>
                                  void runAction(() =>
                                    platformApi.confirmPayment(payment.id),
                                  )
                                }
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger"
                                onClick={() =>
                                  void runAction(() =>
                                    platformApi.rejectPayment(payment.id),
                                  )
                                }
                              >
                                Rejeitar
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {canRecordPayments && (
              <form
                className="row g-2 mt-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!registerCompanyId.trim()) {
                    return;
                  }
                  void runAction(() =>
                    platformApi.registerPayment({
                      companyId: registerCompanyId.trim(),
                      method: registerMethod,
                      reference: registerReference.trim() || undefined,
                      idempotencyKey: `admin-pay-${registerCompanyId.trim()}-${Date.now()}`,
                    }),
                  );
                }}
              >
                <div className="col-12">
                  <h3 className="h6 mb-0">Registar pagamento recebido</h3>
                </div>
                <div className="col-md-4">
                  <label className="form-label" htmlFor="admin-payment-company">
                    Empresa
                  </label>
                  <input
                    id="admin-payment-company"
                    className="form-control"
                    value={registerCompanyId}
                    onChange={(event) =>
                      setRegisterCompanyId(event.target.value)
                    }
                    required
                  />
                </div>
                <div className="col-md-3">
                  <label className="form-label" htmlFor="admin-payment-method">
                    Método
                  </label>
                  <select
                    id="admin-payment-method"
                    className="form-select"
                    value={registerMethod}
                    onChange={(event) => setRegisterMethod(event.target.value)}
                  >
                    <option value="mbway">MB WAY</option>
                    <option value="bank_transfer">Transferência bancária</option>
                    <option value="pix">Pix</option>
                  </select>
                </div>
                <div className="col-md-3">
                  <label
                    className="form-label"
                    htmlFor="admin-payment-reference"
                  >
                    Referência
                  </label>
                  <input
                    id="admin-payment-reference"
                    className="form-control"
                    value={registerReference}
                    onChange={(event) =>
                      setRegisterReference(event.target.value)
                    }
                  />
                </div>
                <div className="col-md-2 d-flex align-items-end">
                  <button type="submit" className="btn btn-primary w-100">
                    Registar e confirmar
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {canReviewReentry && (
        <div className="card mb-4">
          <div className="card-header">
            <h2 className="h5 mb-0">Pedidos de reentrada</h2>
          </div>
          <div className="card-body">
            {reentries.length === 0 ? (
              <p className="mb-0">Não há pedidos de reentrada pendentes.</p>
            ) : (
              <ul className="list-group">
                {reentries.map((request) => (
                  <li key={request.id} className="list-group-item">
                    <p className="mb-1">
                      {request.companyName ?? request.id} —{" "}
                      {request.country ?? "—"}
                    </p>
                    <p className="text-muted">
                      A reentrada cria uma nova contratação na mesma empresa.
                      Não reabre a assinatura cancelada e não concede período
                      experimental nem preço Founder.
                    </p>
                    <label className="form-label" htmlFor={`reentry-${request.id}`}>
                      Motivo da rejeição
                    </label>
                    <input
                      id={`reentry-${request.id}`}
                      className="form-control mb-2"
                      value={reentryReason[request.id] ?? ""}
                      onChange={(event) =>
                        setReentryReason((current) => ({
                          ...current,
                          [request.id]: event.target.value,
                        }))
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-success btn-sm me-2"
                      onClick={() =>
                        void runAction(() =>
                          platformApi.approveReentry(request.id),
                        )
                      }
                    >
                      Aprovar reentrada
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-sm"
                      onClick={() =>
                        void runAction(() =>
                          platformApi.rejectReentry(
                            request.id,
                            reentryReason[request.id] ?? "",
                          ),
                        )
                      }
                    >
                      Rejeitar reentrada
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {canReadSubscriptions && (
        <div className="card mb-4">
          <div className="card-header">
            <h2 className="h5 mb-0">Assinaturas</h2>
          </div>
          <div className="card-body">
            {subscriptions.length === 0 ? (
              <p className="mb-0">Não há assinaturas para mostrar.</p>
            ) : (
              <div className="table-responsive">
                <table className="table align-middle">
                  <thead>
                    <tr>
                      <th>Empresa</th>
                      <th>Estado</th>
                      <th>País</th>
                      <th>Preço acordado</th>
                      <th>Período</th>
                      <th>Cancelamento</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.map((subscription) => (
                      <tr key={subscription.id}>
                        <td>{displayOrDash(subscription.companyName)}</td>
                        <td>{subscriptionStatusLabel(subscription.status)}</td>
                        <td>{displayOrDash(subscription.country)}</td>
                        <td>
                          {subscription.agreedAmount != null
                            ? `${subscription.agreedAmount} ${
                                subscription.currency ?? ""
                              }`
                            : "—"}
                        </td>
                        <td>
                          {subscription.currentPeriodStart
                            ? `${new Date(
                                subscription.currentPeriodStart,
                              ).toLocaleDateString("pt-PT")} — ${
                                subscription.currentPeriodEnd
                                  ? new Date(
                                      subscription.currentPeriodEnd,
                                    ).toLocaleDateString("pt-PT")
                                  : "—"
                              }`
                            : "—"}
                        </td>
                        <td>
                          {subscription.cancelEffectiveAt
                            ? new Date(
                                subscription.cancelEffectiveAt,
                              ).toLocaleDateString("pt-PT")
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {canReadCompany && (
        <div className="card mb-4">
          <div className="card-header">
            <h2 className="h5 mb-0">Suspensões e excepções</h2>
          </div>
          <div className="card-body">
            <div className="row g-2 mb-3">
              <div className="col-md-4">
                <label className="form-label" htmlFor="access-company-id">
                  Empresa
                </label>
                <input
                  id="access-company-id"
                  className="form-control"
                  value={accessCompanyId}
                  onChange={(event) => setAccessCompanyId(event.target.value)}
                />
              </div>
              <div className="col-md-4">
                <label className="form-label" htmlFor="access-reason">
                  Motivo
                </label>
                <input
                  id="access-reason"
                  className="form-control"
                  value={accessReason}
                  onChange={(event) => setAccessReason(event.target.value)}
                />
              </div>
              <div className="col-md-2">
                <label className="form-label" htmlFor="exception-days">
                  Dias
                </label>
                <input
                  id="exception-days"
                  className="form-control"
                  type="number"
                  min={1}
                  max={7}
                  value={exceptionDays}
                  onChange={(event) => setExceptionDays(event.target.value)}
                />
              </div>
            </div>
            <div className="d-flex flex-wrap gap-2 mb-3">
              <button
                type="button"
                className="btn btn-sm btn-outline-secondary"
                onClick={() =>
                  void runAction(() => loadAccessPanel(accessCompanyId))
                }
              >
                Consultar autorização
              </button>
              {canSuspend && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  onClick={() =>
                    void runAction(async () => {
                      await platformApi.suspendCompany(
                        accessCompanyId,
                        accessReason,
                      );
                      await loadAccessPanel(accessCompanyId);
                    })
                  }
                >
                  Suspender
                </button>
              )}
              {canLiftSuspension && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-success"
                  onClick={() =>
                    void runAction(async () => {
                      await platformApi.liftCompanySuspension(
                        accessCompanyId,
                        accessReason,
                      );
                      await loadAccessPanel(accessCompanyId);
                    })
                  }
                >
                  Levantar suspensão
                </button>
              )}
              {canGrantException && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() =>
                    void runAction(async () => {
                      await platformApi.grantFinancialException(accessCompanyId, {
                        reason: accessReason,
                        days: Number(exceptionDays),
                      });
                      await loadAccessPanel(accessCompanyId);
                    })
                  }
                >
                  Conceder excepção
                </button>
              )}
            </div>
            {accessSummary && <p className="mb-3">{accessSummary}</p>}
            {suspensionHistory.length > 0 && (
              <div className="mb-3">
                <h3 className="h6">Histórico de suspensões administrativas</h3>
                <ul className="mb-0">
                  {suspensionHistory.map((row) => (
                    <li key={row.id}>
                      {row.active ? "Activa" : "Levantada"} — {row.reason} —{" "}
                      {new Date(row.startedAt).toLocaleString("pt-PT")}
                      {row.endedAt
                        ? ` até ${new Date(row.endedAt).toLocaleString("pt-PT")}`
                        : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {exceptionHistory.length > 0 && (
              <div>
                <h3 className="h6">Histórico de excepções financeiras</h3>
                <ul className="mb-0">
                  {exceptionHistory.map((row) => (
                    <li key={row.id}>
                      {row.valid ? "Válida" : "Expirada"} — {row.reason} —{" "}
                      {new Date(row.startsAt).toLocaleString("pt-PT")} até{" "}
                      {new Date(row.expiresAt).toLocaleString("pt-PT")}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
