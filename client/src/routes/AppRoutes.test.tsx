import { render, screen } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import AppRoutes from "./AppRoutes";
import authReducer from "../store/slices/authSlice";
import type { AuthState } from "../store/slices/authSlice";
import { user } from "../test/fixtures";
import clientInvitesApi from "../api/endpoints/clientInvites.api";
import { httpError } from "../test/http";

vi.mock("../api/endpoints/clients.api", () => ({
  default: {
    getClients: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    }),
    getClientMe: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: null,
    }),
  },
}));

vi.mock("../api/endpoints/services.api", () => ({
  default: {
    getServices: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    }),
  },
}));

vi.mock("../api/endpoints/employees.api", () => ({
  default: {
    getEmployees: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    }),
  },
}));

vi.mock("../api/endpoints/availability.api", () => ({
  default: {
    getEmployeeAvailabilities: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    }),
  },
}));

vi.mock("../api/endpoints/availabilityExceptions.api", () => ({
  default: {
    getAvailabilityExceptions: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    }),
  },
}));

vi.mock("../api/endpoints/appointments.api", () => ({
  default: {
    getAppointments: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    }),
    getMyAppointments: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    }),
  },
}));

vi.mock("../api/endpoints/publicAppointments.api", () => ({
  default: {
    getByToken: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        id: "apt1",
        startAt: "2099-10-10T14:30:00.000Z",
        endAt: "2099-10-10T15:00:00.000Z",
        status: "scheduled",
        clientName: "Maria Silva",
        service: { id: "svc1", name: "Corte de cabelo" },
        employee: { id: "emp1", name: "João Silva", avatarUrl: null },
      },
    }),
    updateByToken: vi.fn(),
    cancelByToken: vi.fn(),
  },
}));

vi.mock("../api/endpoints/publicBooking.api", () => ({
  default: {
    // Devolve o payload JÁ desembrulhado, como o módulo real faz: o envelope
    // `ApiResponse` é tratado dentro do módulo de API, não na página.
    getServices: vi.fn().mockResolvedValue([
      {
        id: "svc1",
        name: "Corte de cabelo",
        description: null,
        durationMinutes: 45,
        price: 25,
      },
    ]),
    getEmployees: vi.fn().mockResolvedValue([
      { id: "emp1", name: "João Silva", avatarUrl: null },
    ]),
    getAvailability: vi.fn().mockResolvedValue({
      date: "2099-10-10",
      timezone: "Europe/Lisbon",
      slots: [],
    }),
    createAppointment: vi.fn(),
  },
}));

vi.mock("../api/endpoints/clientInvites.api", () => ({
  default: {
    inspect: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        clientName: "Maria Silva",
        companyName: "Studio Aurora",
        email: "maria@email.com",
        expiresAt: "2026-10-14T00:00:00.000Z",
      },
    }),
    accept: vi.fn(),
  },
}));

vi.mock("../api/endpoints/platform.api", () => ({
  default: {
    login: vi.fn(),
    me: vi.fn().mockRejectedValue(new Error("unauthenticated")),
    logout: vi.fn(),
    beginActivation: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        email: "admin@example.com",
        secret: "JBSWY3DPEHPK3PXP",
        otpauthUrl: "otpauth://totp/SchedulerPro",
      },
    }),
    confirmActivation: vi.fn(),
  },
}));

vi.mock("../api/endpoints/company.api", () => ({
  default: {
    getCompany: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: [
        {
          id: "507f1f77bcf86cd799439012",
          name: "salao do centro",
          timezone: "Europe/Lisbon",
          isActive: true,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      ],
    }),
  },
}));

vi.mock("../api/endpoints/reports.api", () => ({
  default: {
    getOverview: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        total: 0,
        byStatus: { scheduled: 0, confirmed: 0, completed: 0, cancelled: 0, "no-show": 0 },
      },
    }),
    getRevenue: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: { completedCount: 0, estimatedRevenue: 0, forecastCount: 0, forecastRevenue: 0 },
    }),
    getTopServices: vi.fn().mockResolvedValue({ success: true, message: "ok", data: [] }),
    getEmployees: vi.fn().mockResolvedValue({ success: true, message: "ok", data: [] }),
    getClients: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: { totalClients: 0, recurringCount: 0, topClients: [] },
    }),
    getCancellations: vi.fn().mockResolvedValue({
      success: true,
      message: "ok",
      data: { total: 0, cancelledCount: 0, cancellationRate: 0 },
    }),
  },
}));

function renderAt(path: string, auth: Partial<AuthState>) {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        user: null,
        mustChangePassword: false,
        isAuthenticated: false,
        isInitializing: true,
        isLoading: false,
        ...auth,
      },
    },
  });

  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </Provider>,
  );
}

describe("AppRoutes", () => {
  it("renders the home page for an authenticated user", async () => {
    renderAt("/", {
      user,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole(
        "heading",
        { name: /bem-vindo ao schedulerpro/i },
        { timeout: 15000 },
      ),
    ).toBeInTheDocument();
  }, 15000);

  it("redirects an unauthenticated user from / to /login", async () => {
    renderAt("/", { isInitializing: false });

    expect(
      await screen.findByRole("heading", { name: /entrar/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/bem-vindo ao schedulerpro/i)).not.toBeInTheDocument();
  });

  it("shows loading while the session is being checked without redirecting", () => {
    renderAt("/", {});

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Carregando...")).toBeInTheDocument();
    expect(screen.queryByText(/bem-vindo ao schedulerpro/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /entrar/i })).not.toBeInTheDocument();
  });

  it("shows loading on unknown paths while the session is being checked", () => {
    renderAt("/unknown", {});

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Carregando...")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /página não encontrada/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /ir para o início/i })).not.toBeInTheDocument();
  });

  it("does not keep an authenticated user on /login", async () => {
    renderAt("/login", {
      user,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
  });

  it("sends a mustChangePassword user from /login to /change-password", async () => {
    renderAt("/login", {
      user,
      mustChangePassword: true,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /alterar palavra-passe/i }),
    ).toBeInTheDocument();
  });

  it("redirects a mustChangePassword user away from /", async () => {
    renderAt("/", {
      user,
      mustChangePassword: true,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /alterar palavra-passe/i }),
    ).toBeInTheDocument();
  });

  it("blocks a normal user from /change-password", async () => {
    renderAt("/change-password", {
      user,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
  });

  it("redirects an unauthenticated user from /change-password to /login", async () => {
    renderAt("/change-password", { isInitializing: false });

    expect(
      await screen.findByRole("heading", { name: /entrar/i }),
    ).toBeInTheDocument();
  });

  it("shows a not-found page for unknown paths when unauthenticated", async () => {
    renderAt("/unknown", { isInitializing: false });

    expect(
      await screen.findByRole("heading", { name: /página não encontrada/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /entrar/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ir para o início/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("shows a not-found page for unknown paths when authenticated", async () => {
    renderAt("/unknown", {
      user,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /página não encontrada/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ir para o painel/i })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("offers portal navigation on unknown paths for CLIENT users", async () => {
    renderAt("/unknown", {
      user: { ...user, role: "CLIENT", clientId: "client1" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /página não encontrada/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ir para o portal/i })).toHaveAttribute(
      "href",
      "/portal",
    );
  });

  it.each([
    ["/clients", "Clientes"],
    ["/services", "Serviços"],
    ["/employees", "Funcionários"],
    ["/availability", "Disponibilidade"],
    ["/appointments", "Agendamentos"],
    ["/reports", "Relatórios"],
    ["/company", "Empresa"],
  ])("renders the %s module page for an authenticated user", async (path, title) => {
    renderAt(path, {
      user,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: title }),
    ).toBeInTheDocument();
  });

  it("redirects a CLIENT role from /company to /portal", async () => {
    renderAt("/company", {
      user: { ...user, role: "CLIENT", clientId: "client1", name: "Cliente Teste" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /olá, cliente teste/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Empresa")).not.toBeInTheDocument();
  });

  it("redirects MANAGER away from the company page", async () => {
    renderAt("/company", {
      user: { ...user, role: "MANAGER" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Empresa")).not.toBeInTheDocument();
  });

  it("redirects EMPLOYEE away from the company page", async () => {
    renderAt("/company", {
      user: { ...user, role: "EMPLOYEE" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Empresa")).not.toBeInTheDocument();
  });

  it("redirects EMPLOYEE away from the employees page", async () => {
    renderAt("/employees", {
      user: { ...user, role: "EMPLOYEE" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Funcionários")).not.toBeInTheDocument();
  });

  it("redirects MANAGER away from the employees page", async () => {
    renderAt("/employees", {
      user: { ...user, role: "MANAGER" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Funcionários" })).not.toBeInTheDocument();
  });

  it("redirects a CLIENT role from /reports to /portal", async () => {
    renderAt("/reports", {
      user: { ...user, role: "CLIENT", clientId: "client1", name: "Cliente Teste" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /olá, cliente teste/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Relatórios")).not.toBeInTheDocument();
  });

  it("redirects EMPLOYEE away from the reports page", async () => {
    renderAt("/reports", {
      user: { ...user, role: "EMPLOYEE" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Relatórios")).not.toBeInTheDocument();
  });

  it("renders the register page for guests", async () => {
    renderAt("/register", { isInitializing: false });

    expect(
      await screen.findByRole("heading", { name: /criar conta/i }),
    ).toBeInTheDocument();
  });

  it("renders the forgot password page for guests", async () => {
    renderAt("/forgot-password", { isInitializing: false });

    expect(
      await screen.findByRole("heading", { name: /recuperar palavra-passe/i }),
    ).toBeInTheDocument();
  });

  it("renders the reset password page", async () => {
    renderAt("/reset-password?token=test", { isInitializing: false });

    expect(
      await screen.findByRole("heading", { name: /redefinir palavra-passe/i }),
    ).toBeInTheDocument();
  });

  it("renders the verify email page", async () => {
    renderAt("/verify-email?token=test", { isInitializing: false });

    expect(await screen.findByRole("status")).toBeInTheDocument();
  });

  it("renders the portal home for a CLIENT user", async () => {
    renderAt("/portal", {
      user: { ...user, role: "CLIENT", clientId: "client1", name: "Cliente Teste" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /olá, cliente teste/i }),
    ).toBeInTheDocument();
  });

  it("renders the portal appointments page for a CLIENT user", async () => {
    renderAt("/portal/agendamentos", {
      user: { ...user, role: "CLIENT", clientId: "client1", name: "Cliente Teste" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /meus agendamentos/i }),
    ).toBeInTheDocument();
  });

  it("renders the portal profile page for a CLIENT user", async () => {
    renderAt("/portal/perfil", {
      user: { ...user, role: "CLIENT", clientId: "client1", name: "Cliente Teste" },
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /meu perfil/i }),
    ).toBeInTheDocument();
  });

  it("redirects a non-CLIENT user from /portal to /", async () => {
    renderAt("/portal", {
      user,
      isAuthenticated: true,
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /bem-vindo ao schedulerpro/i }),
    ).toBeInTheDocument();
  });

  it.each([
    "/portal",
    "/portal/agendamentos",
    "/portal/perfil",
  ])("redirects an unauthenticated CLIENT from %s to /login", async (path) => {
    // Estado típico após a expiração da sessão: credenciais já limpas
    // (isAuthenticated=false), o usuário não pode permanecer preso no portal.
    renderAt(path, {
      user: { ...user, role: "CLIENT", clientId: "client1", name: "Cliente Teste" },
      isInitializing: false,
    });

    expect(
      await screen.findByRole("heading", { name: /entrar/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/olá, cliente teste/i),
    ).not.toBeInTheDocument();
  });

  it("shows login form links to register and forgot-password", async () => {
    renderAt("/login", { isInitializing: false });

    const loginPage = await screen.findByRole("heading", { name: /entrar/i });
    expect(loginPage).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /criar conta/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /esqueceu a palavra-passe/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /administração da plataforma/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /platform\/login/i }),
    ).not.toBeInTheDocument();
  });

  it("abre /platform/login por URL directa sem botão no login da empresa", async () => {
    renderAt("/platform/login", { isInitializing: false });

    expect(
      await screen.findByRole("heading", {
        name: /administração da plataforma/i,
      }),
    ).toBeInTheDocument();
  });

  it("abre /platform/activate por URL directa", async () => {
    renderAt("/platform/activate?token=abc", { isInitializing: false });

    expect(
      await screen.findByRole("heading", {
        name: /activar administrador global/i,
      }),
    ).toBeInTheDocument();
  });

  describe("rota pública /agendar/:token", () => {
    it.each([
      ["sem sessão", { isInitializing: false }],
      [
        "com sessão administrativa aberta",
        { user, isAuthenticated: true, isInitializing: false },
      ],
    ])("abre %s sem redirecionar para o login", async (_case, auth) => {
      renderAt("/agendar/qualquer-token", auth);

      expect(
        await screen.findByRole("heading", { name: /seu agendamento/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /entrar/i }),
      ).not.toBeInTheDocument();
    });

    it("abre durante a inicialização da sessão, sem esperar por ela", async () => {
      renderAt("/agendar/qualquer-token", {});

      expect(
        await screen.findByRole("heading", { name: /seu agendamento/i }),
      ).toBeInTheDocument();
      expect(screen.queryByText("Carregando...")).not.toBeInTheDocument();
    });

    it("não usa o layout autenticado", async () => {
      renderAt("/agendar/qualquer-token", { isInitializing: false });

      await screen.findByRole("heading", { name: /seu agendamento/i });
      expect(document.querySelector(".app-sidebar")).toBeNull();
      expect(document.querySelector(".app-navbar")).toBeNull();
    });

    it("mostra o agendamento do token da rota", async () => {
      renderAt("/agendar/qualquer-token", { isInitializing: false });

      expect(await screen.findByText("Corte de cabelo")).toBeInTheDocument();
      expect(await screen.findByText("João Silva")).toBeInTheDocument();
    });

    it("trata /agendar sem token como link inválido", async () => {
      renderAt("/agendar", { isInitializing: false });

      expect(
        await screen.findByText("Link de agendamento inválido."),
      ).toBeInTheDocument();
    });

    it("não rouba /agendar/:token quando existe o prefixo 'empresa'", async () => {
      // `/agendar/empresa/...` é a nova rota de MARCAÇÃO. O token dinâmico
      // continua a ser seu, e esta é a prova de que as duas não se confundem.
      renderAt("/agendar/qualquer-token", { isInitializing: false });

      expect(
        await screen.findByRole("heading", { name: /seu agendamento/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /marcar atendimento/i }),
      ).not.toBeInTheDocument();
    });

    it("trata /agendar/empresa sem companyId como token, não como marcação", async () => {
      // `/agendar/empresa` sem `companyId` casa com `/agendar/:token` e é
      // gerido como link de gestão — a prova de que a rota nova só entra com o
      // segmento completo.
      renderAt("/agendar/empresa", { isInitializing: false });

      expect(
        await screen.findByRole("heading", { name: /seu agendamento/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /marcar atendimento/i }),
      ).not.toBeInTheDocument();
    });
  });

  describe("rota pública /convite/cliente/:token", () => {
    it.each([
      ["sem sessão", { isInitializing: false }],
      [
        "com sessão administrativa aberta",
        { user, isAuthenticated: true, isInitializing: false },
      ],
    ])("abre %s sem redirecionar para o login", async (_case, auth) => {
      renderAt("/convite/cliente/qualquer-token", auth);

      expect(
        await screen.findByRole(
          "heading",
          { name: /criar conta de cliente/i },
          { timeout: 15000 },
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /entrar/i }),
      ).not.toBeInTheDocument();
    }, 15000);

    it("não usa o layout autenticado", async () => {
      renderAt("/convite/cliente/qualquer-token", { isInitializing: false });

      await screen.findByRole("heading", { name: /criar conta de cliente/i });
      expect(document.querySelector(".app-sidebar")).toBeNull();
      expect(document.querySelector(".app-navbar")).toBeNull();
    });

    it("abre durante a inicialização da sessão, sem esperar por ela", async () => {
      renderAt("/convite/cliente/qualquer-token", {});

      expect(
        await screen.findByRole("heading", { name: /criar conta de cliente/i }),
      ).toBeInTheDocument();
      expect(screen.queryByText("Carregando...")).not.toBeInTheDocument();
    });

    it("mostra o convite consultado pelo token da rota", async () => {
      renderAt("/convite/cliente/qualquer-token", { isInitializing: false });

      expect(await screen.findByText("Studio Aurora")).toBeInTheDocument();
      expect(await screen.findByText("maria@email.com")).toBeInTheDocument();
      expect(clientInvitesApi.inspect).toHaveBeenCalledWith({
        token: "qualquer-token",
      });
    });

    it("mostra o estado inválido quando o convite expirou", async () => {
      vi.mocked(clientInvitesApi.inspect).mockRejectedValueOnce(
        httpError(404, {
          success: false,
          message:
            "Este convite expirou. Solicite um novo convite ao responsável.",
        }),
      );

      renderAt("/convite/cliente/token-expirado", { isInitializing: false });

      expect(
        await screen.findByText(
          "Este convite expirou. Solicite um novo convite ao responsável.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText("Palavra-passe")).not.toBeInTheDocument();
    });
  });

  describe("rota pública /agendar/empresa/:companyId", () => {
    it.each([
      ["sem sessão", { isInitializing: false }],
      [
        "com sessão administrativa aberta",
        { user, isAuthenticated: true, isInitializing: false },
      ],
    ])("abre %s sem redirecionar para o login", async (_case, auth) => {
      renderAt("/agendar/empresa/qualquer-empresa", auth);

      expect(
        await screen.findByRole("heading", { name: /marcar atendimento/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /entrar/i }),
      ).not.toBeInTheDocument();
    });

    it("não usa o layout autenticado", async () => {
      renderAt("/agendar/empresa/qualquer-empresa", { isInitializing: false });

      await screen.findByRole("heading", { name: /marcar atendimento/i });
      expect(document.querySelector(".app-sidebar")).toBeNull();
      expect(document.querySelector(".app-navbar")).toBeNull();
    });

    it("abre durante a inicialização da sessão, sem esperar por ela", async () => {
      renderAt("/agendar/empresa/qualquer-empresa", {});

      expect(
        await screen.findByRole("heading", { name: /marcar atendimento/i }),
      ).toBeInTheDocument();
      expect(screen.queryByText("Carregando...")).not.toBeInTheDocument();
    });

    it("mostra o catálogo da empresa da rota", async () => {
      renderAt("/agendar/empresa/qualquer-empresa", { isInitializing: false });

      expect(await screen.findByText("Corte de cabelo")).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: /seu agendamento/i }),
      ).not.toBeInTheDocument();
    });
  });
});