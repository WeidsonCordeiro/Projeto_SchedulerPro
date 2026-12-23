import { FormEvent, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import authApi from "../api/endpoints/auth.api";
import { getApiError, getFriendlyErrorMessage } from "../api/errors";

export default function RegisterPendingPage() {
  const location = useLocation();
  const emailFromState =
    typeof location.state === "object" &&
    location.state !== null &&
    "email" in location.state &&
    typeof location.state.email === "string"
      ? location.state.email
      : "";

  const [email, setEmail] = useState(emailFromState);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setMessage(null);
    setIsLoading(true);
    try {
      const response = await authApi.resendVerification(email.trim());
      setMessage(response.message);
    } catch (error) {
      setErrorMessage(getFriendlyErrorMessage(getApiError(error)));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="container py-4">
      <div className="row justify-content-center">
      <div className="col-12 col-md-8 col-lg-6">
        <h1 className="h3 mb-3">Confirme o seu e-mail</h1>
        <p>
          A conta foi criada. Enviámos um e-mail de confirmação. O acesso à
          aplicação só fica disponível depois de confirmar o e-mail e de o
          registo cumprir as condições de aprovação.
        </p>
        <p className="text-muted">
          O período experimental só começa quando o servidor o confirmar.
        </p>

        {message && (
          <div className="alert alert-success" role="status">
            {message}
          </div>
        )}
        {errorMessage && (
          <div className="alert alert-danger" role="alert">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleResend} noValidate>
          <div className="mb-3">
            <label htmlFor="pending-email" className="form-label">
              Email
            </label>
            <input
              id="pending-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <button
            type="submit"
            className="btn btn-outline-primary"
            disabled={isLoading || !email.trim()}
          >
            Reenviar confirmação
          </button>
        </form>

        <p className="mt-3 mb-0">
          Já confirmou o e-mail? <Link to="/login">Entrar</Link>
        </p>
      </div>
      </div>
    </div>
  );
}
