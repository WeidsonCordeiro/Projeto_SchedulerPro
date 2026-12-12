import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AutoDismissAlert from "./AutoDismissAlert";

describe("AutoDismissAlert", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls onDismiss after the default success delay", () => {
    const onDismiss = vi.fn();
    render(
      <AutoDismissAlert
        message="Feito."
        variant="success"
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Feito.");
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("dismisses immediately when close is clicked", () => {
    const onDismiss = vi.fn();
    render(
      <AutoDismissAlert message="Feito." onDismiss={onDismiss} />,
    );

    screen.getByRole("button", { name: /fechar mensagem/i }).click();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});