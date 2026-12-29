import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import authApi from "../api/endpoints/auth.api";
import type { VerifyEmailResult } from "../api/endpoints/auth.api";
import { getApiError, getFriendlyErrorMessage } from "../api/errors";
import FullPageLoader from "../components/common/FullPageLoader";

type VerifyState = "loading" | "success" | "error";

function successMessage(result: VerifyEmailResult | null): string {
  if (!result) {
    return "Email verificado com sucesso.";
  }

  if (result.approvalStatus === "rejected") {
    return "Email verificado. O registo foi rejeitado e o período experimental não começou.";
  }

  if (result.trialStarted) {
    return "Email verificado. O período experimental começou.";
  }

  if (result.approvalStatus === "pending") {
    return "Email verificado. O registo aguarda aprovação administrativa.";
  }

  return "Email verificado com sucesso. Pode entrar na sua conta.";
}

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [state, setState] = useState<VerifyState>(
    token ? "loading" : "error",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyEmailResult | null>(null);

  useEffect(() => {
    if (!token) {
      setErrorMessage("Link de verificação inválido ou incompleto.");
      return;
    }

    let active = true;

    (async () => {
      try {
        const response = await authApi.verifyEmail(token);
        if (active) {
          setResult(response.data ?? null);
          setState("success");
        }
      } catch (error) {
        const failure = getApiError(error);
        if (active) {
          setErrorMessage(getFriendlyErrorMessage(failure));
          setState("error");
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  if (state === "loading") {
    return <FullPageLoader />;
  }

  return (
    <div className="row justify-content-center">
      <div className="col-sm-8 col-md-6 col-lg-4">
        {state === "success" ? (
          <div className="alert alert-success" role="alert">
            {successMessage(result)}
          </div>
        ) : (
          <div className="alert alert-danger" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="d-flex justify-content-center gap-3">
          {state === "success" && (
            <Link to="/login" className="btn btn-primary">
              Entrar
            </Link>
          )}
          {state === "error" && (
            <>
              <Link to="/login" className="btn btn-outline-primary">
                Entrar
              </Link>
              <Link to="/forgot-password" className="btn btn-outline-secondary">
                Recuperar palavra-passe
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
