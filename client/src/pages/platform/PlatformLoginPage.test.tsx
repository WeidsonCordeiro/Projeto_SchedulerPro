import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import PlatformLoginPage from "./PlatformLoginPage";

vi.mock("../../api/endpoints/platform.api", () => ({
  default: {
    login: vi.fn(),
  },
}));

describe("PlatformLoginPage", () => {
  it("mostra o formulário de administração sem ligação ao login da empresa", () => {
    render(
      <MemoryRouter>
        <PlatformLoginPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", { name: /administração da plataforma/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Código TOTP")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /criar conta/i })).not.toBeInTheDocument();
  });
});
