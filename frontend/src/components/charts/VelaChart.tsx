import { useEffect, useRef } from "react";
import { VelaWorkspace } from "@luxalgo/vela/workspace";
import type { LocalePack } from "@luxalgo/vela";
import { registerLocale } from "@luxalgo/vela/plugin";
import { buildPineManifest, createPineEngine } from "./pineIndicators";
import { VibeProvider, intervalToVelaTimeframe, velaTimeframeToInterval } from "./VibeProvider";
import { BinanceCryptoProvider } from "./BinanceCryptoProvider";
import { ensureWatchlistPanel, removeWatchlistPanel, setWatchlistCurrentSymbol, setWatchlistPick } from "./VelaWatchlistPanel";
import { ensureNinethPanel, removeNinethPanel } from "./NinethPanel";
import { ensureTemplatesPanel, removeTemplatesPanel, setTemplatesWorkspace } from "./VelaTemplatesPanel";
import { ensureAlertsPanel, removeAlertsPanel, setAlertsCurrentSymbol, setAlertsWorkspace } from "./VelaAlertsPanel";
import { ensureReplayAction } from "./VelaReplayAction";

type LocaleModule = { default: LocalePack };

/**
 * Vela ships interface packs for the app languages except Persian, which
 * still formats numbers and dates through Intl; its chart chrome falls back
 * to English. Packs are loaded on demand so the Charts chunk does not carry
 * eleven translations the reader will never use.
 */
const VELA_LOCALES: Record<string, () => Promise<LocaleModule>> = {
  ar: () => import("@luxalgo/vela/locales/ar"),
  de: () => import("@luxalgo/vela/locales/de"),
  es: () => import("@luxalgo/vela/locales/es"),
  id: () => import("@luxalgo/vela/locales/id"),
  ja: () => import("@luxalgo/vela/locales/ja"),
  ko: () => import("@luxalgo/vela/locales/ko"),
  "pt-BR": () => import("@luxalgo/vela/locales/pt-BR"),
  tr: () => import("@luxalgo/vela/locales/tr"),
  "zh-Hans": () => import("@luxalgo/vela/locales/zh-Hans"),
};

const VELA_LOCALE_TAG: Record<string, string> = {
  "zh-CN": "zh-Hans",
};

export function velaLocaleTag(locale: string): string {
  return VELA_LOCALE_TAG[locale] ?? locale;
}

interface VelaChartProps {
  /** Bare gateway ticker; `VIBE:SYMBOL` still routes for old links. */
  symbol: string;
  /** The app's interval key (`1m`…`1M`). */
  interval: string;
  dark: boolean;
  locale: string;
  direction: "ltr" | "rtl";
  /** Fires when the workspace's own chrome changes symbol or timeframe. */
  onMarketChange?: (symbol: string, interval: string) => void;
}

export function VelaChart({
  symbol,
  interval,
  dark,
  locale,
  direction,
  onMarketChange,
}: VelaChartProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<VelaWorkspace | null>(null);
  const mountedRef = useRef(false);
  const themeRef = useRef(dark);
  const initialRef = useRef({ symbol, interval });
  const marketRef = useRef(onMarketChange);
  marketRef.current = onMarketChange;
  // The two directions of the same truth: what we pushed into the workspace
  // and what its chrome last reported back. Without them a report that lands
  // mid market-switch would rewrite the URL and the props effect would stomp
  // the switch back.
  const pushedRef = useRef({ symbol, interval });
  const reportedRef = useRef<{ symbol: string; interval: string } | null>(null);

  const sameMarket = (a: { symbol: string; interval: string }, b: { symbol: string; interval: string }) =>
    a.symbol === b.symbol && a.interval === b.interval;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const initial = initialRef.current;
    // Contributed panels and actions must be in the registry BEFORE the shell
    // builds its `panels` group, and the watchlist rows swap the active cell's
    // symbol.
    ensureWatchlistPanel();
    ensureNinethPanel();
    ensureTemplatesPanel();
    ensureAlertsPanel();
    ensureReplayAction();
    setWatchlistPick((ticker) => {
      const active = wsRef.current?.active;
      if (active) active.setSymbol(ticker);
    });
    const ws = new VelaWorkspace(host, {
      // Multi-chart capable: the layout dropdown composes grids, the sync
      // switches live in it, and cells pool their state on layout changes.
      layout: "1",
      // Bare symbol: the provider's venue-prefixed index resolves it, and the
      // chrome labels read `NASDAQ:AAPL`, not the app's name.
      symbol: initial.symbol,
      timeframe: intervalToVelaTimeframe(initial.interval),
      // Crypto streams live and keyless from Binance: REST history plus the
      // kline WebSocket pushes every tick into the forming candle. Stocks,
      // ETFs, indices and FX keep routing through the app's own gateway.
      // Registration order is the routing priority, and the crypto provider
      // answers its symbol index from the app catalog (see
      // `BinanceCryptoProvider`), so a bare `BTCUSDT` lands on Binance.
      providers: {
        binance: () => new BinanceCryptoProvider(),
        vibe: () => new VibeProvider([initial.symbol]),
      },
      // Linked panes: moving the crosshair on one cell ghosts the same time on
      // every cell, and a timeframe switch applies to all of them. A BTC grid
      // therefore reads as one market on one clock.
      sync: { crosshair: true, timeframe: true },
      // One Pine engine per cell, and the catalog as a manifest so the shell's
      // own Indicators picker lists it (`enabled: false`: nothing auto-adds).
      engines: { pine: createPineEngine },
      indicators: buildPineManifest(),
      timeframes: ["1", "5", "15", "30", "60", "240", "1D", "W", "1M"],
      topbar: {
        left: ["symbol", "compare", "timeframes", "style", "layout", "indicators", "undo-redo"],
        right: ["actions", "alerts", "panels", "screenshot", "fullscreen"],
      },
      live: true,
      theme: themeRef.current ? "dark" : "light",
      timezone: "exchange",
      persist: true,
      sidebar: {
        top: ["panels"],
        bottom: ["objects", "dataWindow"],
      },
    });
    wsRef.current = ws;
    // Templates read and write the whole workspace document, so they need the
    // live workspace, not just the active chart; alerts report firings through
    // its toast surface.
    setTemplatesWorkspace(ws);
    setAlertsWorkspace(ws);
    mountedRef.current = true;

    // URL params beat the persisted workspace state on every boot; persist
    // restores synchronously, so the restored market is already live here.
    const boot = { symbol: initial.symbol, interval: initial.interval };
    pushedRef.current = boot;
    setAlertsCurrentSymbol(boot.symbol);
    const bootActive = ws.active;
    bootActive?.chart.renderer.set("countdown", true);
    if (bootActive && velaSymbolTicker(bootActive.symbol) !== boot.symbol) {
      bootActive.setSymbol(boot.symbol);
    }
    if (bootActive && bootActive.requestedTimeframe !== intervalToVelaTimeframe(boot.interval)) {
      bootActive.setTimeframe(intervalToVelaTimeframe(boot.interval));
    }

    // The chrome (topbar symbol picker, timeframe chips, bottombar) edits the
    // market in place; report it so the URL stays shareable.
    ws.on("state:changed", () => {
      const active = wsRef.current?.active;
      const report = marketRef.current;
      if (!active || !report) return;
      const market = {
        symbol: velaSymbolTicker(active.symbol),
        interval: velaTimeframeToInterval(active.requestedTimeframe),
      };
      reportedRef.current = market;
      setWatchlistCurrentSymbol(market.symbol);
      setAlertsCurrentSymbol(market.symbol);
      // A report that merely echoes what we pushed needs no URL rewrite.
      if (!sameMarket(market, pushedRef.current)) report(market.symbol, market.interval);
    });

    return () => {
      mountedRef.current = false;
      wsRef.current = null;
      setWatchlistPick(null);
      setTemplatesWorkspace(null);
      setAlertsWorkspace(null);
      setAlertsCurrentSymbol(null);
      removeWatchlistPanel();
      removeNinethPanel();
      removeTemplatesPanel();
      removeAlertsPanel();
      ws.destroy();
    };
  }, []);

  // A URL navigation into the same page swaps the market in place — unless
  // the props are the echo of a workspace report, which must not feed back.
  useEffect(() => {
    const ws = wsRef.current;
    const active = ws?.active;
    if (!ws || !active || !mountedRef.current) return;
    const incoming = { symbol, interval };
    if (reportedRef.current && sameMarket(incoming, reportedRef.current)) return;
    if (sameMarket(incoming, pushedRef.current)) return;
    pushedRef.current = incoming;
    if (velaSymbolTicker(active.symbol) !== symbol) active.setSymbol(symbol);
    if (active.requestedTimeframe !== intervalToVelaTimeframe(interval)) {
      active.setTimeframe(intervalToVelaTimeframe(interval));
    }
  }, [symbol, interval]);

  useEffect(() => {
    if (!mountedRef.current || themeRef.current === dark) return;
    themeRef.current = dark;
    wsRef.current?.setTheme(dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;
    let cancelled = false;
    const tag = velaLocaleTag(locale);
    const load = async () => {
      const loader = VELA_LOCALES[tag];
      if (loader) {
        try {
          const pack = await loader();
          if (!cancelled) registerLocale(pack.default);
        } catch {
          // The translation pack is optional; chart chrome falls back to English.
        }
      }
      if (!cancelled) ws.setLocale({ locale: tag, direction });
    };
    void load();
    return () => { cancelled = true; };
  }, [locale, direction]);

  return <div ref={hostRef} className="h-full w-full" />;
}

/**
 * Any prefixed symbol → the gateway ticker the URL and the backend speak:
 * `VIBE:AAPL`, `NASDAQ:AAPL`, `CRYPTO:BTCUSDT` → `AAPL`, `BTCUSDT`. Gateway
 * symbols never contain a colon, so the last segment is always the ticker.
 */
export function velaSymbolTicker(symbol: string): string {
  const colon = symbol.lastIndexOf(":");
  return colon >= 0 ? symbol.slice(colon + 1) : symbol;
}
