import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import platformApi from "../../api/endpoints/platform.api";
import { getApiError, getFriendlyErrorMessage } from "../../api/errors";

export default function PlatformLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsLoading(true);
    try {
      await platformApi.login({
        email: email.trim(),
        password,
        totpCode: totpCode.trim(),
      });
      navigate("/platform", { replace: true });
    } catch (error) {
      setErrorMessage(getFriendlyErrorMessage(getApiError(error)));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="container py-5" style={{ maxWidth: 480 }}>
      <h1 className="h3 mb-3">Administração da plataforma</h1>
      {errorMessage && (
        <div className="alert alert-danger" role="alert">
          {errorMessage}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className="mb-3">
          <label htmlFor="platform-login-email" className="form-label">
            Email
          </label>
          <input
            id="platform-login-email"
            type="email"
            className="form-control"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="mb-3">
          <label htmlFor="platform-login-password" className="form-label">
            Palavra-passe
          </label>
          <input
            id="platform-login-password"
            type="password"
            className="form-control"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <div className="mb-3">
          <label htmlFor="platform-login-totp" className="form-label">
            Código TOTP
          </label>
          <input
            id="platform-login-totp"
            className="form-control"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={totpCode}
            onChange={(event) => setTotpCode(event.target.value)}
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={isLoading}>
          Entrar
        </button>
      </form>
    </div>
  );
}
