import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { COOKIE_CHOICE_KEY } from "@/lib/cookieConsent";
import { LandingMarket } from "../LandingMarket";

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(COOKIE_CHOICE_KEY, "market");
});

function renderMarket() {
  return render(
    <MemoryRouter>
      <LandingMarket />
    </MemoryRouter>,
  );
}

function widgetConfig(container: HTMLElement, widget: string) {
  const iframe = container.querySelector<HTMLIFrameElement>(
    `iframe[src*="/embed-widget/${widget}/"]`,
  );
  expect(iframe).not.toBeNull();
  const hash = iframe!.src.split("#")[1];
  return JSON.parse(decodeURIComponent(hash));
}

describe("landing market widgets", () => {
  it("loads the live widgets by default when no choice is saved", () => {
    window.localStorage.removeItem(COOKIE_CHOICE_KEY);
    const { container } = renderMarket();
    expect(container.querySelectorAll("iframe")).toHaveLength(3);
    expect(screen.queryByTestId("market-consent-placeholder")).toBeNull();
  });

  it("keeps every iframe off for essential-only and can turn them back on", () => {
    window.localStorage.setItem(COOKIE_CHOICE_KEY, "essential");
    const { container } = renderMarket();
    expect(container.querySelectorAll("iframe")).toHaveLength(0);
    expect(screen.getByTestId("market-consent-placeholder")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Turn market widgets on" }));
    expect(container.querySelectorAll("iframe")).toHaveLength(3);
    expect(window.localStorage.getItem(COOKIE_CHOICE_KEY)).toBe("market");
  });

  it("embeds the three free TradingView widgets directly as iframes", () => {
    const { container } = renderMarket();
    expect(container.querySelectorAll("iframe")).toHaveLength(3);
    // No script injection, no in-app data source: plain TradingView embeds.
    expect(container.querySelector("script[src]")).toBeNull();
    for (const title of ["TradingView ticker tape", "TradingView S&P 500 ETF chart", "TradingView market overview"]) {
      expect(container.querySelector(`iframe[title="${title}"]`)).not.toBeNull();
    }
  });

  it("configures the advanced chart for SPY on TradingView's dark theme", () => {
    const { container } = renderMarket();
    const iframe = container.querySelector<HTMLIFrameElement>('iframe[src*="/embed-widget/advanced-chart/"]');
    expect(iframe!.src).toContain("?locale=en#");
    const config = widgetConfig(container, "advanced-chart");
    expect(config).toMatchObject({
      symbol: "AMEX:SPY",
      interval: "D",
      theme: "dark",
      allow_symbol_change: false,
      hide_side_toolbar: true,
    });
  });

  it("covers indices, forex and crypto in the tape and overview", () => {
    const { container } = renderMarket();
    const tape = widgetConfig(container, "ticker-tape");
    expect(tape.symbols[0]).toEqual({ proName: "FOREXCOM:SPXUSD", title: "S&P 500" });
    expect(tape.colorTheme).toBe("dark");

    const overview = widgetConfig(container, "market-overview");
    expect(overview.tabs.map((tab: { title: string }) => tab.title)).toEqual([
      "Indices",
      "Forex",
      "Crypto",
    ]);
  });

  it("keeps the attribution and chart links on TradingView", () => {
    const { container, getByRole } = renderMarket();
    expect(getByRole("link", { name: /Chart by TradingView/ })).toHaveAttribute(
      "href",
      "https://www.tradingview.com/symbols/AMEX-SPY/",
    );
    expect(container.querySelectorAll("iframe")).toHaveLength(3);
  });
});
