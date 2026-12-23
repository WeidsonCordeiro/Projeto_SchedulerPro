import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PlatformHomePage from "./PlatformHomePage";
import platformApi from "../../api/endpoints/platform.api";
import { httpError, networkError } from "../../test/http";

vi.mock("../../api/endpoints/platform.api", () => ({
  default: {
    me: vi.fn(),
    settings: vi.fn(),
    listRegistrations: vi.fn(),
    listOperationRequests: vi.fn(),
    approveOperationRequest: vi.fn(),
    rejectOperationRequest: vi.fn(),
    logout: vi.fn(),
    updateSettings: vi.fn(),
    approveRegistration: vi.fn(),
    rejectRegistration: vi.fn(),
    reconsiderRegistration: vi.fn(),
    extendTrial: vi.fn(),
  },
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/platform"]}>
      <Routes>
        <Route path="/platform" element={<PlatformHomePage />} />
        <Route path="/platform/login" element={<div>Login administrativo</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("PlatformHomePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("carrega a fila sem settings quando falta PLATFORM_SETTINGS", async () => {
    vi.mocked(platformApi.me).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        id: "admin-1",
        email: "revisor@example.com",
        status: "active",
        permissions: ["PLATFORM_COMPANY_READ", "PLATFORM_REGISTRATION_REVIEW"],
      },
    });
    vi.mocked(platformApi.listRegistrations).mockResolvedValue({
      success: true,
      message: "ok",
      data: [
        {
          id: "507f1f77bcf86cd799439011",
          name: "empresa-fila",
          country: "PT",
          timezone: "Europe/Lisbon",
          isActive: false,
          approvalRequired: true,
          approvalStatus: "pending",
          owner: {
            name: "Owner",
            email: "owner@example.com",
            emailVerified: true,
          },
          trialStartedAt: null,
          trialEndsAt: null,
          trialExtensionDays: 0,
        },
      ],
    });

    renderPage();

    expect(await screen.findByText("empresa-fila")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Aprovar" })).toBeInTheDocument();
    expect(platformApi.settings).not.toHaveBeenCalled();
    expect(platformApi.listRegistrations).toHaveBeenCalled();
    expect(platformApi.listOperationRequests).not.toHaveBeenCalled();
    expect(screen.queryByText("Login administrativo")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /guardar configuração/i }),
    ).not.toBeInTheDocument();
  });

  it("carrega settings quando o administrador tem PLATFORM_SETTINGS", async () => {
    vi.mocked(platformApi.me).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        id: "admin-1",
        email: "admin@example.com",
        status: "active",
        permissions: [
          "PLATFORM_COMPANY_READ",
          "PLATFORM_REGISTRATION_REVIEW",
          "PLATFORM_SETTINGS",
        ],
      },
    });
    vi.mocked(platformApi.settings).mockResolvedValue({
      success: true,
      message: "ok",
      data: { requireCompanyApproval: true },
    });
    vi.mocked(platformApi.listRegistrations).mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    });
    vi.mocked(platformApi.listOperationRequests).mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    });

    renderPage();

    expect(
      await screen.findByRole("button", { name: /guardar configuração/i }),
    ).toBeInTheDocument();
    expect(platformApi.settings).toHaveBeenCalled();
  });

  it("mostra pedidos operacionais e actualiza a fila depois da decisão", async () => {
    vi.mocked(platformApi.me).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        id: "admin-1",
        email: "revisor@example.com",
        status: "active",
        permissions: [
          "PLATFORM_COMPANY_READ",
          "PLATFORM_OPERATION_REQUEST_REVIEW",
        ],
      },
    });
    vi.mocked(platformApi.listRegistrations).mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    });
    vi.mocked(platformApi.listOperationRequests)
      .mockResolvedValueOnce({
        success: true,
        message: "ok",
        data: [
          {
            id: "req-1",
            companyId: "507f1f77bcf86cd799439011",
            type: "deactivate",
            status: "pending",
            requestedBy: "owner-1",
            reason: null,
            decidedBy: null,
            decidedAt: null,
            decisionReason: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            company: {
              id: "507f1f77bcf86cd799439011",
              name: "empresa-operacional",
              isActive: true,
              country: "PT",
              approvalStatus: "approved",
            },
            owner: { name: "Owner", email: "owner@example.com" },
            subscriptionStatus: "trialing",
          },
        ],
      })
      .mockResolvedValueOnce({
        success: true,
        message: "ok",
        data: [],
      });
    vi.mocked(platformApi.approveOperationRequest).mockResolvedValue({
      success: true,
      message: "ok",
      data: null,
    });

    renderPage();

    expect(await screen.findByText("empresa-operacional")).toBeInTheDocument();
    expect(screen.getByText("Desactivação")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("Período experimental")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aprovar" }));

    await waitFor(() => {
      expect(platformApi.approveOperationRequest).toHaveBeenCalledWith(
        "req-1",
        undefined,
      );
    });
    expect(
      await screen.findByText("Não há pedidos operacionais pendentes."),
    ).toBeInTheDocument();
  });

  it("mostra erro quando a decisão operacional falha", async () => {
    vi.mocked(platformApi.me).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        id: "admin-1",
        email: "revisor@example.com",
        status: "active",
        permissions: ["PLATFORM_OPERATION_REQUEST_REVIEW"],
      },
    });
    vi.mocked(platformApi.listOperationRequests).mockResolvedValue({
      success: true,
      message: "ok",
      data: [
        {
          id: "req-2",
          companyId: "507f1f77bcf86cd799439011",
          type: "reactivate",
          status: "pending",
          requestedBy: "owner-1",
          reason: null,
          decidedBy: null,
          decidedAt: null,
          decisionReason: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          company: {
            id: "507f1f77bcf86cd799439011",
            name: "empresa-inactiva",
            isActive: false,
            country: "PT",
            approvalStatus: "approved",
          },
          owner: { name: "Owner", email: "owner@example.com" },
          subscriptionStatus: "trialing",
        },
      ],
    });
    vi.mocked(platformApi.rejectOperationRequest).mockRejectedValue(
      new Error("falhou"),
    );

    renderPage();

    expect(await screen.findByText("empresa-inactiva")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Rejeitar" }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("mostra o motivo e o estado da assinatura, incluindo valores em falta", async () => {
    vi.mocked(platformApi.me).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        id: "admin-1",
        email: "revisor@example.com",
        status: "active",
        permissions: ["PLATFORM_OPERATION_REQUEST_REVIEW"],
      },
    });
    vi.mocked(platformApi.listOperationRequests).mockResolvedValue({
      success: true,
      message: "ok",
      data: [
        {
          id: "req-reason",
          companyId: "507f1f77bcf86cd799439011",
          type: "deactivate",
          status: "pending",
          requestedBy: "owner-1",
          reason: "Encerramento temporário",
          decidedBy: null,
          decidedAt: null,
          decisionReason: null,
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
          company: {
            id: "507f1f77bcf86cd799439011",
            name: "empresa-motivo",
            isActive: true,
            country: "PT",
            approvalStatus: "approved",
          },
          owner: { name: "Owner", email: "owner@example.com" },
          subscriptionStatus: null,
        },
      ],
    });

    renderPage();

    expect(await screen.findByText("empresa-motivo")).toBeInTheDocument();
    expect(screen.getByText("Encerramento temporário")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("redirecciona para login quando a sessão administrativa é 401", async () => {
    vi.mocked(platformApi.me).mockRejectedValue(
      httpError(401, { message: "Não autenticado." }),
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Login administrativo")).toBeInTheDocument();
    });
  });

  it("mostra erro de autorização 403 sem redireccionar para login", async () => {
    vi.mocked(platformApi.me).mockRejectedValue(
      httpError(403, { message: "Acesso administrativo recusado." }),
    );

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Acesso administrativo recusado.",
    );
    expect(screen.queryByText("Login administrativo")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /tentar novamente/i }),
    ).toBeInTheDocument();
  });

  it("mostra erro de servidor 500 e permite nova tentativa", async () => {
    vi.mocked(platformApi.me)
      .mockRejectedValueOnce(httpError(500, { message: "Falha interna." }))
      .mockResolvedValueOnce({
        success: true,
        message: "ok",
        data: {
          id: "admin-1",
          email: "admin@example.com",
          status: "active",
          permissions: ["PLATFORM_COMPANY_READ"],
        },
      });
    vi.mocked(platformApi.listRegistrations).mockResolvedValue({
      success: true,
      message: "ok",
      data: [],
    });

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Falha interna.");
    fireEvent.click(screen.getByRole("button", { name: /tentar novamente/i }));
    expect(
      await screen.findByText("Sessão administrativa de admin@example.com."),
    ).toBeInTheDocument();
  });

  it("mostra falha de rede e permite nova tentativa", async () => {
    vi.mocked(platformApi.me).mockRejectedValue(networkError());

    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /não foi possível conectar ao servidor/i,
    );
    expect(screen.queryByText("Login administrativo")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /tentar novamente/i }),
    ).toBeInTheDocument();
  });
});
