import { ArrowUpRight, BarChart3, ExternalLink, LockKeyhole, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Reveal } from "@/components/landing/Reveal";
import { useCookieChoice } from "@/hooks/useCookieChoice";
import { setCookieChoice } from "@/lib/cookieConsent";

const TV_BASE = "https://www.tradingview-widget.com/embed-widget/";
const CHART_URL = "https://www.tradingview.com/symbols/AMEX-SPY/";

/** TradingView widget locale names, from its widget documentation. */
const TV_LOCALES: Record<string, string> = {
  en: "en",
  "zh-CN": "zh_CN",
  ja: "ja",
  ko: "kr",
  ar: "ar_AE",
  fa: "en",
  es: "es",
  de: "de_DE",
  "pt-BR": "br",
  id: "id",
  tr: "tr",
};

/**
 * The three free TradingView widgets on the landing page — a ticker tape, the
 * advanced chart and a market overview — embedded directly as iframes with
 * TradingView's own embed URLs. No script is injected and no in-app data
 * source is involved; the market data comes straight from TradingView.
 *
 * The widgets are on by default. A stored essential-only choice is the one
 * thing that overrides that default: in that state no iframe is rendered and
 * no third-party request leaves the page. The cookie controls stay available
 * here and on the cookie policy page so the switch works in both directions.
 *
 * An iframe request sends the visitor's IP and page URL to TradingView, and
 * TradingView may set cookies on its own domain.
 *
 * The app root forces color-scheme: dark, and that propagates into the widget
 * iframes, painting their canvas white. Setting colorScheme on each iframe
 * element keeps them on TradingView's dark theme.
 */
export function LandingMarket() {
  const { t, i18n } = useTranslation();
  const choice = useCookieChoice();
  // No stored choice means the product default: live market widgets.
  const marketAllowed = choice !== "essential";
  const tvLocale = TV_LOCALES[i18n.resolvedLanguage ?? i18n.language] ?? "en";
  const src = (widget: string, config: Record<string, unknown>) =>
    `${TV_BASE}${widget}/?locale=${tvLocale}#${encodeURIComponent(JSON.stringify(config))}`;

  const tape = src("ticker-tape", {
    symbols: [
      { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
      { proName: "FOREXCOM:NSXUSD", title: "Nasdaq 100" },
      { proName: "FX_IDC:EURUSD", title: "EUR/USD" },
      { proName: "BITSTAMP:BTCUSD", title: "BTC/USD" },
      { proName: "BITSTAMP:ETHUSD", title: "ETH/USD" },
    ],
    showSymbolLogo: true,
    isTransparent: true,
    displayMode: "adaptive",
    colorTheme: "dark",
  });

  const chart = src("advanced-chart", {
    autosize: true,
    symbol: "AMEX:SPY",
    interval: "D",
    timezone: "Etc/UTC",
    theme: "dark",
    style: "1",
    enable_publishing: false,
    allow_symbol_change: false,
    hide_side_toolbar: true,
    withdateranges: true,
    details: false,
    calendar: false,
    save_image: false,
    studies: [],
    support_host: "https://www.tradingview.com",
  });

  const overview = src("market-overview", {
    colorTheme: "dark",
    dateRange: "1M",
    showChart: true,
    largeChartUrl: "",
    isTransparent: false,
    showSymbolLogo: true,
    showFloatingTooltip: false,
    width: "100%",
    height: "100%",
    tabs: [
      {
        title: "Indices",
        originalTitle: "Indices",
        symbols: [
          { s: "FOREXCOM:SPXUSD", d: "S&P 500" },
          { s: "FOREXCOM:NSXUSD", d: "Nasdaq 100" },
          { s: "FOREXCOM:DJI", d: "Dow 30" },
        ],
      },
      {
        title: "Forex",
        originalTitle: "Forex",
        symbols: [
          { s: "FX_IDC:EURUSD", d: "EUR/USD" },
          { s: "FX_IDC:USDJPY", d: "USD/JPY" },
          { s: "FX_IDC:GBPUSD", d: "GBP/USD" },
        ],
      },
      {
        title: "Crypto",
        originalTitle: "Crypto",
        symbols: [
          { s: "BITSTAMP:BTCUSD", d: "BTC/USD" },
          { s: "BITSTAMP:ETHUSD", d: "ETH/USD" },
          { s: "BINANCE:SOLUSDT", d: "SOL/USDT" },
        ],
      },
    ],
    support_host: "https://www.tradingview.com",
  });

  return (
    <section id="market" aria-labelledby="landing-market-title" className="scroll-mt-20 border-b border-landing-line py-20 md:py-28">
      <div className="mx-auto w-full max-w-7xl px-5 sm:px-8">
        <div className="grid items-start gap-12 lg:grid-cols-[0.78fr_1.22fr] lg:gap-16">
          <Reveal>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-landing-faint">04 / Market</p>
            <h2 id="landing-market-title" className="mt-4 max-w-lg font-serif text-[clamp(32px,4vw,54px)] font-normal leading-[1.02] tracking-[-0.035em]">
              {t("landing.marketTitle")}
            </h2>
            <p className="mt-5 max-w-md text-[16px] leading-relaxed text-landing-muted">
              {t("landing.marketBody")}
            </p>
            <Link to="/agent/charts" className="landing-btn landing-btn-ghost mt-7 h-12 px-6 text-[15px]">
              {t("landing.marketCta")}
              <ArrowUpRight className="h-4 w-4 rtl:flip-x" aria-hidden="true" />
            </Link>
            <p className="mt-7 flex max-w-sm items-start gap-2.5 text-[12.5px] leading-relaxed text-landing-faint">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-landing-muted" aria-hidden="true" />
              {t("landing.marketPrivacy")}
            </p>
          </Reveal>

          <Reveal delay={90}>
            {marketAllowed ? (
              <div className="space-y-6">
                <div className="overflow-hidden rounded-xl border border-landing-line">
                  <iframe
                    src={tape}
                    title="TradingView ticker tape"
                    loading="lazy"
                    style={{ colorScheme: "normal" }}
                    className="block h-[62px] w-full"
                  />
                </div>

                <div className="overflow-hidden rounded-[20px] border border-landing-line bg-landing-night focus-within:ring-2 focus-within:ring-landing-leaf/60">
                  <div className="flex items-center justify-between gap-3 border-b border-landing-line px-4 py-3 sm:px-5">
                    <span className="flex items-center gap-2 font-mono text-[11px] text-landing-soft">
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-landing-leaf" />
                      S&amp;P 500 · SPY
                    </span>
                    <span className="font-mono text-[11px] text-landing-faint">1D · TradingView</span>
                  </div>
                  <iframe
                    src={chart}
                    title="TradingView S&P 500 ETF chart"
                    loading="lazy"
                    style={{ colorScheme: "normal" }}
                    className="block h-[360px] w-full sm:h-[420px]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-landing-line px-4 py-3 text-[11.5px] text-landing-faint sm:px-5">
                    <a href={CHART_URL} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 underline-offset-4 hover:text-landing-soft hover:underline">
                      {t("landing.marketAttribution")}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <span>{t("landing.marketDelayed")}</span>
                  </div>
                </div>

                <div className="overflow-hidden rounded-[20px] border border-landing-line bg-landing-night">
                  <div className="flex items-center justify-between gap-3 border-b border-landing-line px-4 py-3 sm:px-5">
                    <span className="font-mono text-[11px] text-landing-soft">Indices · Forex · Crypto</span>
                    <span className="font-mono text-[11px] text-landing-faint">TradingView</span>
                  </div>
                  <iframe
                    src={overview}
                    title="TradingView market overview"
                    loading="lazy"
                    style={{ colorScheme: "normal" }}
                    className="block h-[400px] w-full sm:h-[440px]"
                  />
                </div>
              </div>
            ) : (
              <div
                data-testid="market-consent-placeholder"
                className="relative isolate overflow-hidden rounded-[20px] border border-landing-line bg-landing-panel p-7 sm:p-9"
              >
                <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.16] [background-image:linear-gradient(rgba(255,255,255,.16)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.16)_1px,transparent_1px)] [background-size:44px_44px]" />
                <span className="inline-flex items-center gap-2 rounded-full border border-landing-line px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-landing-faint">
                  <LockKeyhole className="h-3.5 w-3.5" aria-hidden="true" />
                  Essential only
                </span>
                <h3 className="mt-6 max-w-md font-serif text-[clamp(26px,3vw,38px)] leading-[1.05] tracking-[-0.03em]">
                  Market widgets are off on this device.
                </h3>
                <p className="mt-4 max-w-md text-[14.5px] leading-relaxed text-landing-muted">
                  This device is set to essential-only, so the TradingView tape and chart are not
                  requested. Turning them back on loads the live iframes and lets TradingView set
                  its own cookies.
                </p>
                <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setCookieChoice("market")}
                    className="landing-btn landing-btn-signal h-11 px-5 text-[13.5px] font-medium"
                  >
                    Turn market widgets on
                  </button>
                  <Link to="/cookies" className="landing-btn landing-btn-ghost h-11 px-5 text-[13.5px]">
                    Read the cookie policy
                  </Link>
                </div>
                <div className="mt-7 flex items-center gap-2 text-[11.5px] text-landing-faint">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  Charting by TradingView · delayed data
                </div>
              </div>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}
