import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({
  props: null as Record<string, unknown> | null,
  fireMarketChange: null as ((symbol: string, interval: string) => void) | null,
}));

vi.mock("@/components/charts/VelaChart", () => ({
  velaSymbolTicker: (symbol: string) => symbol.replace(/^vibe:/i, ""),
  VelaChart: (props: {
    symbol: string;
    interval: string;
    onMarketChange?: (symbol: string, interval: string) => void;
  }) => {
    hooks.props = props;
    hooks.fireMarketChange = props.onMarketChange;
    return <button type="button" onClick={() => props.onMarketChange?.("MSFT", "1H")}>swap market</button>;
  },
}));

import { Charts } from "../Charts";

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.pathname + location.search}</div>;
}

function renderPage(entry = "/charts") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Charts />
      <LocationProbe />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  hooks.props = null;
  hooks.fireMarketChange = null;
});

describe("Charts page", () => {
  it("renders the full-page workspace with the default market", () => {
    const { container } = renderPage();
    const page = container.querySelector('[data-testid="charts-page"]');
    expect(page).not.toBeNull();
    expect(page).toHaveClass("flex-1", "min-h-0");
    expect(hooks.props).toMatchObject({ symbol: "BTCUSDT", interval: "1H" });
  });

  it("reads symbol and interval from the URL, stripping the provider prefix", () => {
    renderPage("/charts?symbol=VIBE:MSFT&interval=1H");
    expect(hooks.props).toMatchObject({ symbol: "MSFT", interval: "1H" });
  });

  it("coerces an unknown interval to the 1H default and an empty symbol to BTCUSDT", () => {
    renderPage("/charts?symbol=&interval=2H");
    expect(hooks.props).toMatchObject({ symbol: "BTCUSDT", interval: "1H" });
  });

  it("writes workspace market changes back into the URL without remapping", async () => {
    renderPage("/charts?symbol=AAPL&interval=1D");
    fireEvent.click(screen.getByRole("button", { name: "swap market" }));
    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("symbol=MSFT");
      expect(screen.getByTestId("location")).toHaveTextContent("interval=1H");
    });
    expect(hooks.props).toMatchObject({ symbol: "MSFT", interval: "1H" });
  });

  it("keeps intraday interval keys exactly as the workspace reports them", async () => {
    renderPage("/charts?symbol=AAPL&interval=1D");
    hooks.fireMarketChange?.("BTCUSDT", "5m");
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("interval=5m"));
    expect(hooks.props).toMatchObject({ symbol: "BTCUSDT", interval: "5m" });
  });
});
