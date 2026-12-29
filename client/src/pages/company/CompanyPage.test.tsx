import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CompanyPage from "./CompanyPage";
import companyApi from "../../api/endpoints/company.api";
import authApi from "../../api/endpoints/auth.api";
import { httpError } from "../../test/http";
import { user } from "../../test/fixtures";
import authReducer from "../../store/slices/authSlice";
import companyReducer, {
  selectCompanyTimezone,
} from "../../store/slices/companySlice";
import { formatTimezoneOptionLabel } from "../../config/timezones";
import { getPublicBookingUrl } from "../../config/publicBookingUrl";
import type { Role } from "../../types/auth";
import type { Company } from "../../types/company";

vi.mock("../../api/endpoints/company.api", () => ({
  default: {
    getCompany: vi.fn(),
    updateCompany: vi.fn(),
    listOperationRequests: vi.fn(),
    createOperationRequest: vi.fn(),
    deleteCompany: vi.fn(),
    uploadCompanyLogo: vi.fn(),
    removeCompanyLogo: vi.fn(),
    getBilling: vi.fn(),
    getAccess: vi.fn(),
    listPayments: vi.fn(),
    submitPayment: vi.fn(),
    cancelSubscription: vi.fn(),
    listReentry: vi.fn(),
    requestReentry: vi.fn(),
  },
}));

vi.mock("../../api/endpoints/auth.api", () => ({
  default: {
    logout: vi.fn(),
  },
}));

const loadedCompany: Company = {
  id: "507f1f77bcf86cd799439012",
  name: "salao do centro",
  timezone: "Europe/Lisbon",
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function makeStore(role: Role | null = "OWNER") {
  return configureStore({
    reducer: { auth: authReducer, company: companyReducer },
    preloadedState: {
      auth: {
        user: role ? { ...user, role } : null,
        mustChangePassword: false,
        isAuthenticated: Boolean(role),
        isInitializing: false,
        isLoading: false,
      },
    },
  });
}

function renderPage(role: Role | null = "OWNER") {
  const store = makeStore(role);
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/company"]}>
        <Routes>
          <Route path="/company" element={<CompanyPage />} />
          <Route path="/login" element={<div>Login page</div>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return store;
}

function mockViewportDesktop() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })),
  });
}

function getTimezoneCombobox() {
  return screen.getByRole("combobox", { name: "Timezone" });
}

function selectTimezoneBySearch(iana: string) {
  fireEvent.click(getTimezoneCombobox());
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: iana },
  });
  fireEvent.click(
    screen.getByRole("option", {
      name: formatTimezoneOptionLabel(iana),
    }),
  );
}

describe("CompanyPage", () => {
  const writeText = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockViewportDesktop();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    vi.mocked(companyApi.getCompany).mockResolvedValue({
      success: true,
      message: "ok",
      data: [loadedCompany],
    });
    vi.mocked(companyApi.listOperationRequests).mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    });
    vi.mocked(companyApi.getAccess).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        ownerReadAllowed: true,
        operationalAllowed: true,
        reason: null,
        reasons: [],
        evaluatedAt: "2026-12-28T00:00:00.000Z",
      },
    });
    vi.mocked(companyApi.listReentry).mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    });
    vi.mocked(companyApi.getBilling).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        companyId: loadedCompany.id,
        country: "PT",
        currency: "EUR",
        subscription: {
          id: "sub-1",
          status: "trialing",
          trialStartedAt: "2026-01-01T00:00:00.000Z",
          trialEndsAt: "2026-01-31T00:00:00.000Z",
          currentPeriodStart: null,
          currentPeriodEnd: null,
          graceEndsAt: null,
          agreedAmount: null,
          priceKind: null,
          founder: false,
        },
        proposal: {
          founderAmount: 49.99,
          standardAmount: 79.99,
          currency: "EUR",
        },
        payments: [],
      },
    });
  });

  it("shows a loading state while fetching", () => {
    vi.mocked(companyApi.getCompany).mockImplementation(
      () => new Promise(() => {}),
    );

    renderPage();

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("A carregar empresa…")).toBeInTheDocument();
  });

  it("renders the company data and the edit form for OWNER", async () => {
    const store = renderPage();

    expect(
      await screen.findByRole("heading", { name: "Empresa" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("salao do centro");
    expect(getTimezoneCombobox()).toHaveTextContent(
      formatTimezoneOptionLabel("Europe/Lisbon"),
    );
    expect(screen.getByText("Ativa")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /pedir desactivação/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /pedir reactivação/i }),
    ).not.toBeInTheDocument();
    const publicUrl = screen.getByLabelText("Link público de agendamento");
    expect(publicUrl).toHaveValue(
      `${window.location.origin}/agendar/empresa/${loadedCompany.id}`,
    );
    expect((publicUrl as HTMLInputElement).value).not.toMatch(
      /clientId|notes|publicAccessToken|credential/i,
    );
    expect(
      screen.getByRole("button", { name: /salvar alterações/i }),
    ).toBeInTheDocument();
    // A empresa carregada também alimenta o estado de sessão (timezone).
    await waitFor(() => {
      expect(store.getState().company.company).toEqual(loadedCompany);
      expect(store.getState().auth.user?.companyTimezone).toBe("Europe/Lisbon");
      expect(selectCompanyTimezone(store.getState())).toBe("Europe/Lisbon");
    });
  });

  it("builds production links from the configured frontend URL", () => {
    const url = getPublicBookingUrl(loadedCompany.id, "https://frontend.example.com/");
    expect(url).toBe(`https://frontend.example.com/agendar/empresa/${loadedCompany.id}`);
    expect(url).not.toContain("localhost");
  });

  it("copies the public booking link and shows temporary feedback", async () => {
    writeText.mockResolvedValue(undefined);
    renderPage();

    await screen.findByLabelText("Link público de agendamento");
    fireEvent.click(screen.getByRole("button", { name: "Copiar link" }));

    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/agendar/empresa/${loadedCompany.id}`,
    );
    expect(await screen.findByRole("status")).toHaveTextContent("Link público copiado.");
  });

  it("shows a useful message when clipboard access fails", async () => {
    writeText.mockRejectedValue(new Error("clipboard denied"));
    renderPage();

    await screen.findByLabelText("Link público de agendamento");
    fireEvent.click(screen.getByRole("button", { name: "Copiar link" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Não foi possível copiar o link. Copie-o manualmente.",
    );
  });

  it("opens the public booking link in a separate tab", async () => {
    renderPage();

    await screen.findByLabelText("Link público de agendamento");
    const openLink = screen.getByRole("link", { name: "Abrir link" });
    expect(openLink).toHaveAttribute(
      "href",
      `${window.location.origin}/agendar/empresa/${loadedCompany.id}`,
    );
    expect(openLink).toHaveAttribute("target", "_blank");
    expect(openLink).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("renders the company data and the edit form for ADMIN", async () => {
    renderPage("ADMIN");

    expect(
      await screen.findByRole("heading", { name: "Empresa" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("salao do centro");
    expect(
      screen.getByRole("button", { name: /salvar alterações/i }),
    ).toBeInTheDocument();
  });

  it("shows an error with retry when loading fails", async () => {
    vi.mocked(companyApi.getCompany)
      .mockRejectedValueOnce(httpError(500, { message: "Erro interno do servidor." }))
      .mockResolvedValueOnce({
        success: true,
        message: "ok",
        data: [loadedCompany],
      });

    renderPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Erro interno do servidor.");

    fireEvent.click(screen.getByRole("button", { name: /tentar novamente/i }));

    expect(
      await screen.findByRole("combobox", { name: "Timezone" }),
    ).toHaveTextContent(formatTimezoneOptionLabel("Europe/Lisbon"));
  });

  it("shows a message when the authenticated company is not found", async () => {
    vi.mocked(companyApi.getCompany).mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    });

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Empresa não encontrada.",
    );
  });

  it("blocks users without COMPANY_READ without calling the API", () => {
    renderPage("CLIENT");

    expect(
      screen.getByText("Não tem permissão para aceder a esta página."),
    ).toBeInTheDocument();
    expect(companyApi.getCompany).not.toHaveBeenCalled();
  });

  it("blocks MANAGER without calling the API", () => {
    renderPage("MANAGER");

    expect(
      screen.getByText("Não tem permissão para aceder a esta página."),
    ).toBeInTheDocument();
    expect(companyApi.getCompany).not.toHaveBeenCalled();
  });

  it("blocks EMPLOYEE without calling the API", () => {
    renderPage("EMPLOYEE");

    expect(
      screen.getByText("Não tem permissão para aceder a esta página."),
    ).toBeInTheDocument();
    expect(companyApi.getCompany).not.toHaveBeenCalled();
  });

  it("updates the company and shows success feedback", async () => {
    const updated: Company = {
      ...loadedCompany,
      name: "salao novo",
      timezone: "America/Sao_Paulo",
    };
    vi.mocked(companyApi.updateCompany).mockResolvedValue({
      success: true,
      message: "Empresa atualizada com sucesso.",
      data: updated,
    });

    const store = renderPage();

    await screen.findByLabelText("Nome");

    fireEvent.change(screen.getByLabelText("Nome"), {
      target: { value: "Salao Novo" },
    });
    selectTimezoneBySearch("America/Sao_Paulo");
    fireEvent.click(screen.getByRole("button", { name: /salvar alterações/i }));

    expect(await screen.findByText("Empresa atualizada com sucesso.")).toBeInTheDocument();
    expect(companyApi.updateCompany).toHaveBeenCalledWith(loadedCompany.id, {
      name: "Salao Novo",
      timezone: "America/Sao_Paulo",
    });
    await waitFor(() => {
      expect(store.getState().company.company).toEqual(updated);
      expect(store.getState().auth.user?.companyTimezone).toBe("America/Sao_Paulo");
      expect(selectCompanyTimezone(store.getState())).toBe("America/Sao_Paulo");
      expect(store.getState().auth.user?.companyName).toBe("salao novo");
    });
  });

  it("shows server validation errors on save and keeps the form enabled", async () => {
    vi.mocked(companyApi.getCompany).mockResolvedValue({
      success: true,
      message: "ok",
      data: [loadedCompany],
    });
    vi.mocked(companyApi.updateCompany).mockRejectedValue(
      httpError(409, { message: "Já existe uma empresa com este nome." }),
    );

    renderPage();

    await screen.findByLabelText("Nome");

    fireEvent.change(screen.getByLabelText("Nome"), {
      target: { value: "outro nome" },
    });
    fireEvent.click(screen.getByRole("button", { name: /salvar alterações/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Já existe uma empresa com este nome.",
    );
    expect(
      screen.getByRole("button", { name: /salvar alterações/i }),
    ).toBeEnabled();
  });

  describe("lifecycle", () => {
    it("shows reactivate for OWNER when the company is inactive", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [{ ...loadedCompany, isActive: false }],
      });

      renderPage();

      expect(await screen.findByText("Inativa")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /pedir reactivação/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /pedir desactivação/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
      expect(screen.getByText("Europe/Lisbon")).toBeInTheDocument();
    });

    it("does not show lifecycle actions for ADMIN", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [{ ...loadedCompany, isActive: false }],
      });

      renderPage("ADMIN");

      await screen.findByText("Inativa");
      expect(
        screen.queryByRole("button", { name: /pedir desactivação/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /pedir reactivação/i }),
      ).not.toBeInTheDocument();
    });

    it("pede desactivação sem alterar o estado visível da empresa", async () => {
      vi.mocked(companyApi.createOperationRequest).mockResolvedValue({
        success: true,
        message: "ok",
        data: {
          id: "req-1",
          companyId: loadedCompany.id,
          type: "deactivate",
          status: "pending",
          requestedBy: "owner",
          reason: null,
          decidedBy: null,
          decidedAt: null,
          decisionReason: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      });
      vi.mocked(companyApi.listOperationRequests)
        .mockResolvedValueOnce({ success: true, message: "ok", data: [] })
        .mockResolvedValueOnce({
          success: true,
          message: "ok",
          data: [
            {
              id: "req-1",
              companyId: loadedCompany.id,
              type: "deactivate",
              status: "pending",
              requestedBy: "owner",
              reason: null,
              decidedBy: null,
              decidedAt: null,
              decisionReason: null,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
        });

      renderPage();
      await screen.findByRole("button", { name: /pedir desactivação/i });
      fireEvent.click(screen.getByRole("button", { name: /pedir desactivação/i }));
      fireEvent.click(screen.getByRole("button", { name: /enviar pedido/i }));

      expect(
        await screen.findByText(/pedido de desactivação registado/i),
      ).toBeInTheDocument();
      expect(companyApi.createOperationRequest).toHaveBeenCalledWith(
        loadedCompany.id,
        { type: "deactivate", reason: undefined },
      );
      expect(screen.getByText("Ativa")).toBeInTheDocument();
      expect(
        await screen.findByText(/pedido operacional pendente/i),
      ).toBeInTheDocument();
    });

    it("não envia o pedido quando a confirmação é cancelada", async () => {
      renderPage();
      await screen.findByRole("button", { name: /pedir desactivação/i });
      fireEvent.click(screen.getByRole("button", { name: /pedir desactivação/i }));
      fireEvent.click(screen.getByRole("button", { name: /cancelar/i }));
      expect(companyApi.createOperationRequest).not.toHaveBeenCalled();
    });

    it("pede reactivação e mantém a empresa inactiva enquanto o pedido está pendente", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [{ ...loadedCompany, isActive: false }],
      });
      vi.mocked(companyApi.createOperationRequest).mockResolvedValue({
        success: true,
        message: "ok",
        data: {
          id: "req-2",
          companyId: loadedCompany.id,
          type: "reactivate",
          status: "pending",
          requestedBy: "owner",
          reason: null,
          decidedBy: null,
          decidedAt: null,
          decisionReason: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      });

      renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /pedir reactivação/i }),
      );
      fireEvent.click(screen.getByRole("button", { name: /enviar pedido/i }));

      expect(
        await screen.findByText(/pedido de reactivação registado/i),
      ).toBeInTheDocument();
      expect(screen.getByText("Inativa")).toBeInTheDocument();
    });

    it("não envia o pedido de reactivação quando a confirmação é cancelada", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [{ ...loadedCompany, isActive: false }],
      });

      renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /pedir reactivação/i }),
      );
      fireEvent.click(screen.getByRole("button", { name: /cancelar/i }));
      expect(companyApi.createOperationRequest).not.toHaveBeenCalled();
    });

    it("apresenta os estados do pedido em português", async () => {
      vi.mocked(companyApi.listOperationRequests).mockResolvedValue({
        success: true,
        message: "ok",
        data: [
          {
            id: "req-approved",
            companyId: loadedCompany.id,
            type: "deactivate",
            status: "approved",
            requestedBy: "owner",
            reason: null,
            decidedBy: "admin",
            decidedAt: "2026-01-02T00:00:00.000Z",
            decisionReason: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-02T00:00:00.000Z",
          },
          {
            id: "req-rejected",
            companyId: loadedCompany.id,
            type: "reactivate",
            status: "rejected",
            requestedBy: "owner",
            reason: null,
            decidedBy: "admin",
            decidedAt: "2026-01-03T00:00:00.000Z",
            decisionReason: null,
            createdAt: "2026-01-02T00:00:00.000Z",
            updatedAt: "2026-01-03T00:00:00.000Z",
          },
          {
            id: "req-pending-label",
            companyId: loadedCompany.id,
            type: "deactivate",
            status: "pending",
            requestedBy: "owner",
            reason: null,
            decidedBy: null,
            decidedAt: null,
            decisionReason: null,
            createdAt: "2026-01-04T00:00:00.000Z",
            updatedAt: "2026-01-04T00:00:00.000Z",
          },
        ],
      });

      renderPage();

      expect(await screen.findByText(/Desactivação — Aprovado/)).toBeInTheDocument();
      expect(screen.getByText(/Reactivação — Rejeitado/)).toBeInTheDocument();
      expect(screen.getByText(/Desactivação — Pendente/)).toBeInTheDocument();
      expect(screen.queryByText(/— pending/)).not.toBeInTheDocument();
    });

    it("mostra feedback quando o pedido falha", async () => {
      vi.mocked(companyApi.createOperationRequest).mockRejectedValue(
        httpError(403, { message: "Operação não permitida." }),
      );

      renderPage();
      await screen.findByRole("button", { name: /pedir desactivação/i });
      fireEvent.click(screen.getByRole("button", { name: /pedir desactivação/i }));
      fireEvent.click(screen.getByRole("button", { name: /enviar pedido/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Operação não permitida.",
      );
    });

    it("mostra o pedido pendente sem apresentar a empresa como desactivada", async () => {
      vi.mocked(companyApi.listOperationRequests).mockResolvedValue({
        success: true,
        message: "ok",
        data: [
          {
            id: "req-pending",
            companyId: loadedCompany.id,
            type: "deactivate",
            status: "pending",
            requestedBy: "owner",
            reason: null,
            decidedBy: null,
            decidedAt: null,
            decisionReason: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
        ],
      });

      renderPage();

      expect(await screen.findByText("Ativa")).toBeInTheDocument();
      expect(
        screen.getByText(/pedido operacional pendente/i),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /pedir desactivação/i }),
      ).not.toBeInTheDocument();
    });
  });

  describe("soft delete", () => {
    it("shows the danger zone for OWNER when the company is active", async () => {
      renderPage("OWNER");

      expect(await screen.findByTestId("company-danger-zone")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /eliminar empresa/i }),
      ).toBeInTheDocument();
    });

    it("does not show delete when the company is inactive", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [{ ...loadedCompany, isActive: false }],
      });

      renderPage("OWNER");
      await screen.findByText("Inativa");

      expect(screen.queryByTestId("company-danger-zone")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /eliminar empresa/i }),
      ).not.toBeInTheDocument();
    });

    it("does not show the danger zone for ADMIN", async () => {
      renderPage("ADMIN");
      await screen.findByLabelText("Nome");

      expect(screen.queryByTestId("company-danger-zone")).not.toBeInTheDocument();
    });

    it("opens the modal without calling delete", async () => {
      renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /eliminar empresa/i }),
      );

      expect(
        screen.getByRole("heading", { name: /eliminar empresa/i }),
      ).toBeInTheDocument();
      expect(companyApi.deleteCompany).not.toHaveBeenCalled();
    });

    it("does not delete when the user cancels", async () => {
      renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /eliminar empresa/i }),
      );
      fireEvent.click(screen.getByRole("button", { name: /cancelar/i }));

      expect(companyApi.deleteCompany).not.toHaveBeenCalled();
    });

    it("deletes, logs out, clears store and navigates to login", async () => {
      vi.mocked(companyApi.deleteCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: null,
      });
      vi.mocked(authApi.logout).mockResolvedValue({
        success: true,
        message: "ok",
      });

      const store = renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /eliminar empresa/i }),
      );
      fireEvent.click(screen.getByRole("button", { name: /^eliminar$/i }));

      await waitFor(() => {
        expect(companyApi.deleteCompany).toHaveBeenCalledWith(loadedCompany.id);
      });
      expect(authApi.logout).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(store.getState().auth.isAuthenticated).toBe(false);
        expect(store.getState().company.company).toBeNull();
      });
      expect(await screen.findByText("Login page")).toBeInTheDocument();
    });

    it("keeps the session and shows feedback when delete fails", async () => {
      vi.mocked(companyApi.deleteCompany).mockRejectedValue(
        httpError(403, { message: "Operação não permitida." }),
      );

      const store = renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /eliminar empresa/i }),
      );
      fireEvent.click(screen.getByRole("button", { name: /^eliminar$/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Operação não permitida.",
      );
      expect(authApi.logout).not.toHaveBeenCalled();
      expect(store.getState().auth.isAuthenticated).toBe(true);
    });

    it("keeps the session when delete is blocked by open appointments (409)", async () => {
      vi.mocked(companyApi.deleteCompany).mockRejectedValue(
        httpError(409, {
          code: "COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS",
          message:
            "Não é possível eliminar a empresa enquanto existirem agendamentos futuros ou em curso. Conclua ou cancele esses agendamentos antes de continuar.",
        }),
      );

      const store = renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /eliminar empresa/i }),
      );
      fireEvent.click(screen.getByRole("button", { name: /^eliminar$/i }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        /agendamentos futuros ou em curso/i,
      );
      expect(authApi.logout).not.toHaveBeenCalled();
      expect(store.getState().auth.isAuthenticated).toBe(true);
    });

    it("disables confirm while delete is in progress", async () => {
      let resolveDelete!: (
        value: Awaited<ReturnType<typeof companyApi.deleteCompany>>,
      ) => void;
      vi.mocked(companyApi.deleteCompany).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveDelete = resolve;
          }),
      );

      renderPage("OWNER");
      fireEvent.click(
        await screen.findByRole("button", { name: /eliminar empresa/i }),
      );
      const confirm = screen.getByRole("button", { name: /^eliminar$/i });
      fireEvent.click(confirm);

      await waitFor(() => {
        expect(confirm).toBeDisabled();
      });

      resolveDelete({ success: true, message: "ok", data: null });
      vi.mocked(authApi.logout).mockResolvedValue({
        success: true,
        message: "ok",
      });
    });
  });

  describe("inactive UX", () => {
    it("OWNER keeps page-specific inactive guidance without duplicating the global notice", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [{ ...loadedCompany, isActive: false }],
      });

      renderPage("OWNER");

      await screen.findByText(/este link não aceita novos agendamentos/i);
      expect(
        screen.queryByTestId("company-inactive-notice"),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: /Pedir reactivação/i }),
      ).toBeInTheDocument();
    });

    it("hides manual reactivation while the first commercial activation is pending", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [
          {
            ...loadedCompany,
            isActive: false,
            operationalReactivationAllowed: false,
            approvalStatus: "pending",
          },
        ],
      });

      renderPage("OWNER");

      expect(
        await screen.findByRole("heading", {
          name: /aguardar a primeira activação/i,
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /pedir reactivação/i }),
      ).not.toBeInTheDocument();
    });

    it("ADMIN stays read-only without page-level inactive notice or reactivation", async () => {
      vi.mocked(companyApi.getCompany).mockResolvedValue({
        success: true,
        message: "ok",
        data: [{ ...loadedCompany, isActive: false }],
      });

      renderPage("ADMIN");

      await screen.findByText(/este link não aceita novos agendamentos/i);
      expect(
        screen.queryByTestId("company-inactive-notice"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /pedir reactivação/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Nome")).not.toBeInTheDocument();
    });

    it("ADMIN keeps the edit form when the company is active", async () => {
      renderPage("ADMIN");

      expect(await screen.findByLabelText("Nome")).toBeInTheDocument();
      expect(
        screen.queryByTestId("company-inactive-notice"),
      ).not.toBeInTheDocument();
    });
  });

  it("mostra a proposta comercial e o pagamento submetido sem o tratar como confirmado", async () => {
    vi.mocked(companyApi.getBilling).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        companyId: loadedCompany.id,
        country: "PT",
        currency: "EUR",
        subscription: {
          id: "sub-1",
          status: "trialing",
          trialStartedAt: "2026-01-01T00:00:00.000Z",
          trialEndsAt: "2026-01-31T00:00:00.000Z",
          currentPeriodStart: null,
          currentPeriodEnd: null,
          graceEndsAt: null,
          agreedAmount: null,
          priceKind: null,
          founder: false,
        },
        proposal: {
          founderAmount: 49.99,
          standardAmount: 79.99,
          currency: "EUR",
        },
        payments: [
          {
            id: "pay-1",
            companyId: loadedCompany.id,
            subscriptionId: "sub-1",
            amount: 49.99,
            currency: "EUR",
            method: "mbway",
            reference: "MBW-1",
            status: "submitted",
            submittedAt: "2026-01-10T00:00:00.000Z",
            confirmedAt: null,
            rejectedAt: null,
            administratorId: null,
            periodStart: null,
            periodEnd: null,
            note: null,
          },
        ],
      },
    });

    renderPage("OWNER");

    expect(await screen.findByText("Assinatura e pagamentos")).toBeInTheDocument();
    expect(screen.getByText("Autorização da empresa")).toBeInTheDocument();
    expect(screen.getByText(/Operação interna:/)).toBeInTheDocument();
    expect(screen.getAllByText("Submetido").length).toBeGreaterThan(0);
    expect(screen.queryByText("Confirmado")).not.toBeInTheDocument();
    expect(screen.getByText(/Proposta:/)).toBeInTheDocument();
  });

  it("mostra erro de consulta da autorização sem tratar a empresa como bloqueada", async () => {
    vi.mocked(companyApi.getAccess).mockRejectedValue(
      httpError(500, { message: "falha" }),
    );

    renderPage("OWNER");

    expect(await screen.findByText("Autorização da empresa")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText(/Operação interna:/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /tentar novamente/i }),
    ).toBeInTheDocument();
  });

  it("mostra o pedido de cancelamento comercial sem o confundir com a desactivação", async () => {
    renderPage();
    expect(
      await screen.findByRole("button", {
        name: "Pedir cancelamento comercial",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/não é a desactivação operacional/i),
    ).toBeInTheDocument();
  });

  describe("responsive markup", () => {
    it("exposes a stable test id and structure on the public booking link group", async () => {
      renderPage();

      const group = await screen.findByTestId("company-public-booking-link");
      expect(group).toHaveClass("input-group", "company-public-booking-link");

      const scoped = within(group);
      expect(scoped.getByLabelText("Link público de agendamento")).toHaveAttribute(
        "type",
        "url",
      );
      expect(
        scoped.getByRole("button", { name: "Copiar link" }),
      ).toBeInTheDocument();
      expect(scoped.getByRole("link", { name: "Abrir link" })).toBeInTheDocument();
    });

    it("wraps the logo uploader in the responsive company-form-logo-uploader container", async () => {
      renderPage();

      await screen.findByLabelText("Nome");
      const wrapper = document.querySelector(".company-form-logo-uploader");
      expect(wrapper).not.toBeNull();
      expect(
        within(wrapper as HTMLElement).getByLabelText("Adicionar logo"),
      ).toBeInTheDocument();
    });
  });
});
