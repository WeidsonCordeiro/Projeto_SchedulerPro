import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store";
import {
  clearSessionExpirationMessage,
  setCredentials,
  setLoading,
} from "../store/slices/authSlice";
import authApi from "../api/endpoints/auth.api";
import { getApiError, getFriendlyErrorMessage } from "../api/errors";
import { loadSessionCompany, reconcileCompanySliceWithSession } from "../app/loadSessionCompany";
import AutoDismissAlert from "../components/common/AutoDismissAlert";

interface FieldErrors {
  email?: string;
  password?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isLoading = useAppSelector((state) => state.auth.isLoading);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const sessionExpirationMessage = useAppSelector(
    (state) => state.auth.sessionExpirationMessage
  );

  // Feedback de sessão encerrada pelo backend (inatividade, duração máxima ou
  // sessão inválida). O interceptor grava a mensagem no Redux antes de limpar
  // a Sessão; aqui ela é consumida uma única vez e removida do estado global.
  useEffect(() => {
    if (sessionExpirationMessage) {
      setErrorMessage(sessionExpirationMessage);
      dispatch(clearSessionExpirationMessage());
    }
  }, [sessionExpirationMessage, dispatch]);

  useEffect(() => {
    const fromState = (location.state as { successMessage?: string } | null)
      ?.successMessage;
    if (!fromState) {
      return;
    }
    setSuccessMessage(fromState);
    navigate(location.pathname, { replace: true, state: {} });
  }, [location.pathname, location.state, navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const errors: FieldErrors = {
      email: validateEmail(email),
      password: password ? undefined : "A palavra-passe é obrigatória.",
    };
    setFieldErrors(errors);

    if (errors.email || errors.password) {
      return;
    }

    dispatch(setLoading(true));
    try {
      const response = await authApi.login({
        email: email.trim(),
        password,
      });
      const session = response.data;
      if (!session) {
        throw new Error("Resposta inválida do servidor.");
      }
      dispatch(setCredentials(session));
      reconcileCompanySliceWithSession(dispatch, session);
      await loadSessionCompany(dispatch, session);
    } catch (error) {
      const failure = getApiError(error);
      setErrorMessage(getFriendlyErrorMessage(failure));
      dispatch(setLoading(false));
    }
  }

  return (
    <div className="row">
      <div className="col-12">
        <h1 className="h3 mb-3">Entrar</h1>

        <AutoDismissAlert
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />
        <AutoDismissAlert
          message={errorMessage}
          variant="danger"
          onDismiss={() => setErrorMessage(null)}
        />

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-3">
            <label htmlFor="login-email" className="form-label">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              className={`form-control ${
                fieldErrors.email ? "is-invalid" : ""
              }`}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            {fieldErrors.email && (
              <div className="invalid-feedback">{fieldErrors.email}</div>
            )}
          </div>

          <div className="mb-3">
            <label htmlFor="login-password" className="form-label">
              Palavra-passe
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              className={`form-control ${
                fieldErrors.password ? "is-invalid" : ""
              }`}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {fieldErrors.password && (
              <div className="invalid-feedback">{fieldErrors.password}</div>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary w-100"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <span
                  className="spinner-border spinner-border-sm me-2"
                  aria-hidden="true"
                />
                Entrando...
              </>
            ) : (
              "Entrar"
            )}
          </button>
        </form>

        <div className="mt-3 text-center">
          <div className="d-flex justify-content-center gap-3">
            <Link to="/forgot-password">Esqueceu a palavra-passe?</Link>
            <span className="text-muted">|</span>
            <Link to="/register">Criar conta</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function validateEmail(value: string): string | undefined {
  if (!value.trim()) {
    return "O email é obrigatório.";
  }
  if (!EMAIL_PATTERN.test(value)) {
    return "Informe um email válido.";
  }
  return undefined;
}
