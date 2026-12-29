import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import platformApi from "../../api/endpoints/platform.api";
import { getApiError, getFriendlyErrorMessage } from "../../api/errors";

export default function PlatformActivatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get("token") ?? "";
  const [token, setToken] = useState(tokenFromUrl);
  const [secret, setSecret] = useState<string | null>(null);
  const [otpauthUrl, setOtpauthUrl] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function startActivation(rawToken: string) {
    const trimmed = rawToken.trim();
    if (!trimmed) {
      setErrorMessage("Token de activação em falta.");
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);
    try {
      const response = await platformApi.beginActivation(trimmed);
      if (!response.data) {
        setErrorMessage("Não foi possível iniciar a activação.");
        return;
      }
      setToken(trimmed);
      setSecret(response.data.secret);
      setOtpauthUrl(response.data.otpauthUrl);
    } catch (error) {
      setErrorMessage(getFriendlyErrorMessage(getApiError(error)));
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!tokenFromUrl) {
      return;
    }

    navigate("/platform/activate", { replace: true });
    void startActivation(tokenFromUrl);
    // O token da URL é lido uma vez e retirado do histórico.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenFromUrl, navigate]);

  async function handleTokenSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await startActivation(token);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);
    try {
      await platformApi.confirmActivation(token.trim(), totpCode.trim());
      setSuccess(true);
    } catch (error) {
      setErrorMessage(getFriendlyErrorMessage(getApiError(error)));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="container py-5" style={{ maxWidth: 480 }}>
      <h1 className="h3 mb-3">Activar administrador global</h1>
      {errorMessage && (
        <div className="alert alert-danger" role="alert">
          {errorMessage}
        </div>
      )}
      {success ? (
        <div className="alert alert-success" role="alert">
          MFA confirmado. Pode entrar em{" "}
          <Link to="/platform/login">/platform/login</Link>.
        </div>
      ) : (
        <>
          {!secret && (
            <form onSubmit={handleTokenSubmit} className="mb-3">
              <label htmlFor="platform-activate-token" className="form-label">
                Token de activação
              </label>
              <input
                id="platform-activate-token"
                className="form-control mb-3"
                autoComplete="one-time-code"
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isLoading || !token.trim()}
              >
                Continuar
              </button>
            </form>
          )}
          {secret && (
            <div className="mb-3">
              <p>Configure o autenticador com este segredo TOTP:</p>
              <p>
                <code>{secret}</code>
              </p>
              {otpauthUrl && (
                <p className="small text-muted text-break">{otpauthUrl}</p>
              )}
            </div>
          )}
          {secret && (
            <form onSubmit={handleSubmit}>
              <div className="mb-3">
                <label htmlFor="platform-activate-totp" className="form-label">
                  Código TOTP
                </label>
                <input
                  id="platform-activate-totp"
                  className="form-control"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={totpCode}
                  onChange={(event) => setTotpCode(event.target.value)}
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isLoading || !secret}
              >
                Confirmar MFA
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
