import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import platformApi, {
  type PlatformAdministratorSession,
} from "../../api/endpoints/platform.api";

export default function PlatformHomePage() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<PlatformAdministratorSession | null>(null);

  useEffect(() => {
    platformApi
      .me()
      .then((response) => {
        if (response.data) {
          setAdmin(response.data);
        }
      })
      .catch(() => {
        navigate("/platform/login", { replace: true });
      });
  }, [navigate]);

  async function handleLogout() {
    await platformApi.logout();
    navigate("/platform/login", { replace: true });
  }

  if (!admin) {
    return <p className="p-4">A carregar a sessão administrativa...</p>;
  }

  return (
    <div className="container py-5">
      <h1 className="h3 mb-3">Plataforma SchedulerPro</h1>
      <p>Sessão administrativa de {admin.email}.</p>
      <p className="text-muted">
        O dashboard global completo será disponibilizado numa fase posterior.
      </p>
      <button type="button" className="btn btn-outline-secondary" onClick={handleLogout}>
        Terminar sessão
      </button>
    </div>
  );
}
