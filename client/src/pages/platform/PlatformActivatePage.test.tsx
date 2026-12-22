import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PlatformActivatePage from "./PlatformActivatePage";
import platformApi from "../../api/endpoints/platform.api";

vi.mock("../../api/endpoints/platform.api", () => ({
  default: {
    beginActivation: vi.fn(),
    confirmActivation: vi.fn(),
  },
}));

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

describe("PlatformActivatePage", () => {
  beforeEach(() => {
    vi.mocked(platformApi.beginActivation).mockReset();
  });

  it("permite colar o token quando a URL não o traz", () => {
    render(
      <MemoryRouter initialEntries={["/platform/activate"]}>
        <PlatformActivatePage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: /activar administrador global/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Token de activação")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continuar/i })).toBeInTheDocument();
    expect(platformApi.beginActivation).not.toHaveBeenCalled();
  });

  it("lê o token da URL, envia-o no corpo e retira-o do histórico", async () => {
    vi.mocked(platformApi.beginActivation).mockResolvedValue({
      success: true,
      message: "ok",
      data: {
        email: "admin@example.com",
        secret: "JBSWY3DPEHPK3PXP",
        otpauthUrl: "otpauth://totp/SchedulerPro",
      },
    });

    render(
      <MemoryRouter initialEntries={["/platform/activate?token=abc"]}>
        <LocationProbe />
        <Routes>
          <Route path="/platform/activate" element={<PlatformActivatePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(platformApi.beginActivation).toHaveBeenCalledWith("abc");
    });
    expect(screen.getByTestId("location")).toHaveTextContent("/platform/activate");
    expect(screen.getByTestId("location")).not.toHaveTextContent("token=");
    expect(await screen.findByText("JBSWY3DPEHPK3PXP")).toBeInTheDocument();
  });
});
