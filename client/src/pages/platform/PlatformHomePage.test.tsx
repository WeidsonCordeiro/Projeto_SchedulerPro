import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PlatformHomePage from "./PlatformHomePage";
import platformApi from "../../api/endpoints/platform.api";

vi.mock("../../api/endpoints/platform.api", () => ({
  default: {
    me: vi.fn(),
    settings: vi.fn(),
    listRegistrations: vi.fn(),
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

    renderPage();

    expect(
      await screen.findByRole("button", { name: /guardar configuração/i }),
    ).toBeInTheDocument();
    expect(platformApi.settings).toHaveBeenCalled();
  });

  it("redirecciona para login só quando a sessão administrativa falha", async () => {
    vi.mocked(platformApi.me).mockRejectedValue(new Error("unauthorized"));

    renderPage();

    await waitFor(() => {
      expect(screen.getByText("Login administrativo")).toBeInTheDocument();
    });
  });
});
