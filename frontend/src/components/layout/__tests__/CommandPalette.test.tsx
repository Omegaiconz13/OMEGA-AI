import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandPalette } from "../CommandPalette";
import { useSessionsStore } from "@/stores/sessions";

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}{location.search}</p>;
}

function renderPalette(onClose = vi.fn()) {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <CommandPalette open onClose={onClose} />
      <Routes>
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
  return { onClose };
}

describe("CommandPalette", () => {
  beforeEach(() => {
    useSessionsStore.setState({
      sessions: [
        {
          session_id: "s-1",
          title: "Opening range review",
          status: "completed",
          updated_at: "2025-01-01T00:00:00Z",
        },
      ],
      phase: "settled",
      error: null,
    });
  });

  it("searches routes, sessions, and symbols, then navigates", async () => {
    const user = userEvent.setup();
    renderPalette();
    const input = await screen.findByRole("combobox", { name: /Search routes/i });

    await user.type(input, "apple");
    const option = await screen.findByRole("option", { name: /AAPL/i });
    await user.click(option);

    expect(screen.getByTestId("location")).toHaveTextContent("/charts?symbol=AAPL&interval=1H");
  });

  it("moves the active result with the keyboard and opens it on Enter", async () => {
    const user = userEvent.setup();
    renderPalette();
    const input = await screen.findByRole("combobox", { name: /Search routes/i });

    await user.type(input, "apple");
    await user.keyboard("{ArrowDown}{ArrowUp}{Enter}");

    expect(screen.getByTestId("location")).toHaveTextContent("/charts?symbol=AAPL");
  });

  it("finds a recent session by title", async () => {
    const user = userEvent.setup();
    renderPalette();
    const input = await screen.findByRole("combobox", { name: /Search routes/i });

    await user.type(input, "opening");
    await user.click(await screen.findByRole("option", { name: /Opening range review/i }));

    expect(screen.getByTestId("location")).toHaveTextContent("/agent/chat?session=s-1");
  });

  it("closes on Escape and reports no matches", async () => {
    const user = userEvent.setup();
    const { onClose } = renderPalette();
    const input = await screen.findByRole("combobox", { name: /Search routes/i });

    await user.type(input, "zzzzz");
    expect(screen.getByText("No matches")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledOnce();
  });
});
