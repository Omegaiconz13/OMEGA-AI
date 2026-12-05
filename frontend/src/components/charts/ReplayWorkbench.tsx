import { useEffect, useMemo, useState } from "react";
import type { WidgetContext } from "@luxalgo/vela";
import { useTranslation } from "react-i18next";
import { ExternalLink } from "lucide-react";
import { filterChartLibrary } from "./chartLibrary";
import { manualTradeMetrics } from "./chartTools";

const DEFAULT_SCRIPT = `//@version=5\nindicator("My indicator", overlay=true)\nlength = input.int(20, "Length")\nplot(ta.sma(close, length), "SMA")`;

type ReadoutRenderer = WidgetContext["chart"]["renderer"] & {
  onCrosshairMove(callback: (event: { ohlc: { close: number } | null }) => void): () => void;
  dataWindowReadout(): { ohlc: { c: string } | null } | null;
};

function Price({ value }: { value: number }) {
  return <>{new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(value)}</>;
}

export function ReplayWorkbench({ context }: { context: WidgetContext }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"editor" | "library">("editor");
  const [price, setPrice] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [script, setScript] = useState(DEFAULT_SCRIPT);
  const [scriptError, setScriptError] = useState("");
  const [entry, setEntry] = useState("100");
  const [stop, setStop] = useState("95");
  const [target, setTarget] = useState("110");
  const [quantity, setQuantity] = useState("1");

  useEffect(() => {
    const chart = context.chart;
    const renderer = chart.renderer as ReadoutRenderer;
    const syncPrice = () => {
      const close = renderer.dataWindowReadout()?.ohlc?.c;
      if (close) {
        const parsed = Number(close.replace(/,/g, ""));
        if (Number.isFinite(parsed)) setPrice(parsed);
      }
    };
    const unsubscribers = [
      renderer.onCrosshairMove((event) => {
        if (event.ohlc) setPrice(event.ohlc.close);
      }),
      chart.on("replay:start", syncPrice),
      chart.on("replay:step", syncPrice),
      chart.on("replay:tick", syncPrice),
      chart.on("replay:end", syncPrice),
      chart.on("bar", (bar) => setPrice(bar.close)),
      chart.on("market:changed", () => { setPrice(null); syncPrice(); }),
    ];
    syncPrice();
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [context]);

  const library = useMemo(() => filterChartLibrary(query), [query]);
  const metrics = useMemo(() => {
    if (price === null) return null;
    return manualTradeMetrics({
      entry: Number(entry), stop: Number(stop), target: Number(target),
      quantity: Number(quantity), price,
    });
  }, [entry, stop, target, quantity, price]);

  const runScript = async () => {
    setScriptError("");
    const existing = context.chart.indicators().find((indicator) => indicator.id === "vibe-user-pine");
    if (existing) {
      const result = await existing.updateCode(script);
      if (!result.ok) setScriptError(result.error?.message ?? t("charts.tools.scriptFailed"));
      return;
    }
    context.addIndicator({ name: t("charts.tools.customScript"), script, id: "vibe-user-pine", language: "pine" });
    setScriptError("");
  };

  const applyLibraryScript = (source: string) => {
    setScript(source);
    setTab("editor");
  };

  const inputClass = "w-full rounded border border-border bg-background px-2 py-1.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring";
  const buttonClass = "inline-flex items-center justify-center gap-1.5 rounded border border-border px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-40";

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <nav className="flex shrink-0 gap-1 border-b border-border p-2" aria-label={t("charts.tools.panelTabs")}>
        {(["editor", "library"] as const).map((value) => (
          <button key={value} type="button" onClick={() => setTab(value)} aria-pressed={tab === value}
            className={`rounded px-2.5 py-1.5 text-xs ${tab === value ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            {t(`charts.tools.${value}`)}
          </button>
        ))}
      </nav>

      {tab === "editor" ? (
        <section className="min-h-0 flex-1 overflow-y-auto p-3" aria-label={t("charts.tools.pineEditor")}>
          <h3 className="mb-2 text-xs font-semibold">{t("charts.tools.tradePlan")}</h3>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.entry")}<input className={inputClass} type="number" value={entry} onChange={(event) => setEntry(event.target.value)} /></label>
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.stopPrice")}<input className={inputClass} type="number" value={stop} onChange={(event) => setStop(event.target.value)} /></label>
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.target")}<input className={inputClass} type="number" value={target} onChange={(event) => setTarget(event.target.value)} /></label>
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.quantity")}<input className={inputClass} type="number" min="0" step="any" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          </div>
          <div className="mt-3 rounded-md border border-border p-3 text-xs">
            <div className="flex justify-between py-1 text-muted-foreground"><span>{t("charts.tools.replayPrice")}</span><strong className="text-foreground">{price === null ? "—" : <Price value={price} />}</strong></div>
            {metrics ? <>
              <div className="flex justify-between py-1"><span>{t("charts.tools.openPnl")}</span><strong className={metrics.pnl >= 0 ? "text-success" : "text-destructive"}>{metrics.pnl >= 0 ? "+" : ""}<Price value={metrics.pnl} /></strong></div>
              <div className="flex justify-between py-1 text-muted-foreground"><span>{t("charts.tools.maxRisk")}</span><strong className="text-foreground"><Price value={metrics.risk} /></strong></div>
              <div className="flex justify-between py-1 text-muted-foreground"><span>{t("charts.tools.rewardRisk")}</span><strong className="text-foreground">{metrics.rewardRisk.toFixed(2)}R</strong></div>
            </> : <p className="pt-2 text-[11px] text-muted-foreground">{t("charts.tools.validLongPlan")}</p>}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">{t("charts.tools.manualOnly")}</p>
          <p className="mb-2 mt-4 text-[11px] text-muted-foreground">{t("charts.tools.pineHelp")}</p>
          <textarea aria-label={t("charts.tools.pineEditor")} className="min-h-48 w-full resize-y rounded border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground outline-none focus:ring-1 focus:ring-ring" spellCheck={false} value={script} onChange={(event) => setScript(event.target.value)} />
          {scriptError && <p role="alert" className="mt-2 text-xs text-destructive">{scriptError}</p>}
          <button type="button" className={`${buttonClass} mt-2`} onClick={() => void runScript()}>{t("charts.tools.runScript")}</button>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">{t("charts.tools.pinetsLicense")}</p>
        </section>
      ) : (
        <section className="min-h-0 flex-1 overflow-y-auto p-3" aria-label={t("charts.tools.library")}>
          <input className={`${inputClass} mb-3`} type="search" aria-label={t("charts.tools.searchIndicators")} placeholder={t("charts.tools.searchIndicators")} value={query} onChange={(event) => setQuery(event.target.value)} />
          <ul className="space-y-2">
            {library.map((item) => <li key={item.id} className="rounded-md border border-border p-2.5">
              <div className="flex items-start justify-between gap-2"><div><h3 className="text-xs font-medium">{item.name}</h3><p className="mt-0.5 text-[10px] text-muted-foreground">{item.category}</p></div><button type="button" className={buttonClass} onClick={() => applyLibraryScript(item.script)}>{t("charts.tools.editExample")}</button></div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{item.description}</p>
            </li>)}
          </ul>
          {library.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">{t("charts.tools.noIndicators")}</p>}
          <div className="mt-4 border-t border-border pt-3 text-[10px] leading-relaxed text-muted-foreground">
            {t("charts.tools.luxalgoAttribution")} <a className="inline-flex items-center gap-1 text-foreground underline underline-offset-2" href="https://www.luxalgo.com/library/" target="_blank" rel="noreferrer">LuxAlgo Library <ExternalLink size={10} /></a>
          </div>
        </section>
      )}
    </div>
  );
}
