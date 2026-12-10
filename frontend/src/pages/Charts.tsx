import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { useThemeDark } from "@/lib/theme-store";
import { VelaChart, velaSymbolTicker } from "@/components/charts/VelaChart";

const INTERVALS = ["1m", "5m", "15m", "30m", "1H", "4H", "1D", "1W", "1M"];

function readInterval(value: string | null): string {
  return value && INTERVALS.includes(value) ? value : "1H";
}

/**
 * The chart fills the whole page and is driven by its own full workspace
 * chrome (symbol picker, timeframes, styles, indicators, drawing tools,
 * object tree, data window, replay); the URL carries `symbol` and
 * `interval` so any view stays linkable.
 */
export function Charts() {
  const { t, i18n } = useTranslation();
  const dark = useThemeDark();
  const [searchParams, setSearchParams] = useSearchParams();

  // Bitcoin is the front page: crypto charts stream live from Binance, so the
  // workspace opens on a market that ticks the moment it mounts.
  const symbol = (searchParams.get("symbol") ?? "BTCUSDT").trim() || "BTCUSDT";
  const interval = readInterval(searchParams.get("interval"));

  // VelaChart reports app interval keys ("1m"…"1M"), already converted from
  // Vela's timeframe notation.
  const onMarketChange = useCallback((nextSymbol: string, intervalKey: string) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("symbol", nextSymbol);
        next.set("interval", intervalKey);
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  // The workspace persists its own state; when the URL names a symbol or
  // interval, it wins on every boot.
  const bootRef = useRef({ symbol, interval });
  useEffect(() => {
    bootRef.current = { symbol, interval };
  }, [symbol, interval]);

  return (
    <div className="flex-1 min-h-0" data-testid="charts-page">
      {/* The chart's own chrome has no document heading, so the route supplies
          one for screen readers without taking space from the chart. */}
      <h1 className="sr-only">{t("charts.title")}</h1>
      <VelaChart
        symbol={velaSymbolTicker(symbol)}
        interval={interval}
        dark={dark}
        locale={i18n.resolvedLanguage ?? i18n.language}
        direction={i18n.dir() === "rtl" ? "rtl" : "ltr"}
        onMarketChange={onMarketChange}
      />
    </div>
  );
}
