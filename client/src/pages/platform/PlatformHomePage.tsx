import { FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import platformApi, {
  type PlatformAdministratorSession,
  type PlatformOperationRequest,
  type PlatformRegistration,
} from "../../api/endpoints/platform.api";
import { getApiError, getFriendlyErrorMessage } from "../../api/errors";

function displayOrDash(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "—";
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

      const [settings, queue, operations] = await Promise.all([
        canReadSettings ? platformApi.settings() : Promise.resolve(null),
        canReadQueue ? platformApi.listRegistrations() : Promise.resolve(null),
        canReviewOperations
          ? platformApi.listOperationRequests("pending")
          : Promise.resolve(null),
      ]);

      if (settings?.data) {
        setRequireCompanyApproval(settings.data.requireCompanyApproval);
      }
      setRegistrations(queue?.data ?? []);
      setOperationRequests(operations?.data ?? []);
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
    </div>
  );
}
