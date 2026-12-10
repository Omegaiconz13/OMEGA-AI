import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ScriptRun, WidgetContext } from "@luxalgo/vela";
import { useTranslation } from "react-i18next";
import { Copy, ExternalLink, Plus, Save, Square, Trash2 } from "lucide-react";
import { filterChartLibrary, isStrategyScript, type ChartLibraryEntry } from "./chartLibrary";
import { manualTradeMetrics } from "./chartTools";
import {
  chartIdFor,
  createScript,
  declaredTitle,
  deleteScript,
  isStrategyCode,
  loadScripts,
  saveScript,
  saveScripts,
  scriptProblem,
  type StudioScript,
} from "@/lib/pine/studioScripts";

type Tab = "editor" | "library" | "chart" | "plan";

interface RunningScript {
  id: string;
  title: string;
  visible: boolean;
  strategy: boolean;
}

type ReadoutRenderer = WidgetContext["chart"]["renderer"] & {
  onCrosshairMove(callback: (event: { ohlc: { close: number } | null }) => void): () => void;
  dataWindowReadout(): { ohlc: { c: string } | null } | null;
};

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });

function Price({ value }: { value: number }) {
  return <>{numberFormat.format(value)}</>;
}

/**
 * The Pine Studio: the panel where a script is written, saved, run and watched.
 *
 * Four surfaces, one source of truth — the chart. The shelf (localStorage) holds
 * drafts, the chart holds the running scripts, and every chart event refreshes
 * the lists, so a script added from the Indicators menu shows up here too.
 */
export function PineStudio({ context }: { context: WidgetContext }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>("editor");
  const [scripts, setScripts] = useState<StudioScript[]>(() => loadScripts());
  const [activeId, setActiveId] = useState<string | null>(() => loadScripts()[0]?.id ?? null);
  const [code, setCode] = useState(() => loadScripts()[0]?.code ?? "");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [running, setRunning] = useState<RunningScript[]>([]);
  const [strategyRun, setStrategyRun] = useState<ScriptRun | null>(null);
  const [query, setQuery] = useState("");
  const [price, setPrice] = useState<number | null>(null);
  const [entry, setEntry] = useState("100");
  const [stop, setStop] = useState("95");
  const [target, setTarget] = useState("110");
  const [quantity, setQuantity] = useState("1");
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const active = scripts.find((script) => script.id === activeId) ?? null;
  const activeChartId = active ? chartIdFor(active.id) : null;
  const dirty = active ? active.code !== code : code.trim().length > 0;

  const refresh = useCallback(() => {
    const chart = context.chart;
    setRunning(
      chart
        .indicators()
        .filter((handle) => handle.language === "pine")
        .map((handle) => ({
          id: handle.id,
          title: handle.title,
          visible: handle.visible,
          strategy: isStrategyScript(handle.source ?? ""),
        })),
    );
  }, [context]);

  // Every surface of the chart that changes what is running, or what it computed.
  useEffect(() => {
    const chart = context.chart;
    const off = [
      chart.on("indicator:added", refresh),
      chart.on("indicator:removed", refresh),
      chart.on("indicator:inputs", refresh),
      chart.on("indicator:error", ({ id, error: failure }) => {
        if (mountedRef.current) {
          setBusy(false);
          setError(failure.message);
          void id;
        }
      }),
      chart.on("script:run", (run) => {
        if (!mountedRef.current) return;
        setBusy(false);
        if (run.strategy) setStrategyRun(run);
      }),
      chart.on("market:changed", refresh),
    ];
    const renderer = chart.renderer as ReadoutRenderer;
    const syncPrice = () => {
      const close = renderer.dataWindowReadout()?.ohlc?.c;
      if (!close) return;
      const parsed = Number(close.replace(/,/g, ""));
      if (Number.isFinite(parsed)) setPrice(parsed);
    };
    const offPrice = [
      renderer.onCrosshairMove((event) => {
        if (event.ohlc) setPrice(event.ohlc.close);
      }),
      chart.on("bar", (bar) => setPrice(bar.close)),
      chart.on("replay:step", syncPrice),
      chart.on("replay:tick", syncPrice),
      chart.on("market:changed", () => { setPrice(null); syncPrice(); }),
    ];
    refresh();
    syncPrice();
    return () => {
      off.forEach((unsubscribe) => unsubscribe());
      offPrice.forEach((unsubscribe) => unsubscribe());
    };
  }, [context, refresh]);

  // Persist the shelf whenever it changes; the studio owns no other storage.
  useEffect(() => { saveScripts(scripts); }, [scripts]);

  const selectScript = useCallback((script: StudioScript | null) => {
    setActiveId(script?.id ?? null);
    setCode(script?.code ?? "");
    setError("");
    setNotice("");
  }, []);

  const onNew = useCallback(() => {
    const created = createScript(scripts);
    setScripts((current) => [created, ...current]);
    selectScript(created);
    setTab("editor");
  }, [scripts, selectScript]);

  const onDuplicate = useCallback(() => {
    if (!active) return;
    const created = createScript(scripts, active.code);
    setScripts((current) => [created, ...current]);
    selectScript(created);
  }, [active, scripts, selectScript]);

  const onDelete = useCallback(() => {
    if (!active) return;
    const chart = context.chart;
    const live = chart.indicators().find((handle) => handle.id === chartIdFor(active.id));
    live?.remove();
    const remaining = deleteScript(scripts, active.id);
    setScripts(remaining);
    selectScript(remaining[0] ?? null);
    refresh();
  }, [active, context, scripts, selectScript, refresh]);

  const onSave = useCallback(() => {
    if (!active) return;
    const next = { ...active, code, name: active.name };
    setScripts((current) => saveScript(current, next));
    setNotice(t("charts.studio.saved"));
  }, [active, code, t]);

  const runCode = useCallback(
    async (source: string, scriptId: string, title: string) => {
      const chart = context.chart;
      const id = chartIdFor(scriptId);
      const problem = scriptProblem(source);
      if (problem) {
        setError(
          problem.kind === "imports"
            ? t("charts.studio.scriptImports", { libraries: problem.libraries.join(", ") })
            : t(problem.kind === "empty" ? "charts.studio.scriptEmpty" : "charts.studio.scriptDeclaration"),
        );
        return false;
      }
      setError("");
      setNotice("");
      setBusy(true);
      const existing = chart.indicators().find((handle) => handle.id === id);
      if (existing) {
        const result = await existing.updateCode(source);
        if (!mountedRef.current) return false;
        setBusy(false);
        if (!result.ok) {
          setError(result.error?.message ?? t("charts.tools.scriptFailed"));
          return false;
        }
        refresh();
        return true;
      }
      try {
        context.addIndicator({ id, name: title, script: source, language: "pine" });
        refresh();
        return true;
      } catch (failure) {
        setBusy(false);
        setError(failure instanceof Error ? failure.message : String(failure));
        return false;
      }
    },
    [context, refresh, t],
  );

  const onRun = useCallback(async () => {
    let target = active;
    if (!target) {
      const created = createScript(scripts, code || undefined);
      setScripts((current) => [created, ...current]);
      setActiveId(created.id);
      target = created;
    }
    const source = code.trim() ? code : target.code;
    const name = declaredTitle(source) ?? target.name;
    setScripts((current) => saveScript(current, { ...target, code: source, name }));
    await runCode(source, target.id, name);
  }, [active, code, runCode, scripts]);

  const onRemoveFromChart = useCallback(() => {
    if (!active) return;
    context.chart.indicators().find((handle) => handle.id === chartIdFor(active.id))?.remove();
    refresh();
  }, [active, context, refresh]);

  const onAddLibraryEntry = useCallback(
    (item: ChartLibraryEntry) => {
      void runCode(item.script, `lib.${item.id}`, item.name);
      setTab("chart");
    },
    [runCode],
  );

  const library = useMemo(() => filterChartLibrary(query), [query]);
  const metrics = useMemo(() => {
    if (price === null) return null;
    return manualTradeMetrics({
      entry: Number(entry),
      stop: Number(stop),
      target: Number(target),
      quantity: Number(quantity),
      price,
    });
  }, [entry, stop, target, quantity, price]);

  const inputClass =
    "w-full rounded border border-border bg-background px-2 py-1.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring";
  const buttonClass =
    "inline-flex items-center justify-center gap-1.5 rounded border border-border px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-40";
  const tabLabels: Record<Tab, string> = {
    editor: t("charts.tools.editor"),
    library: t("charts.tools.library"),
    chart: t("charts.studio.chartTab"),
    plan: t("charts.studio.planTab"),
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <nav className="flex shrink-0 flex-wrap gap-1 border-b border-border p-2" aria-label={t("charts.tools.panelTabs")}>
        {(Object.keys(tabLabels) as Tab[]).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            aria-pressed={tab === value}
            className={`rounded px-2.5 py-1.5 text-xs ${tab === value ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {tabLabels[value]}
          </button>
        ))}
      </nav>

      {tab === "editor" && (
        <section className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3" aria-label={t("charts.tools.pineEditor")}>
          <div className="flex items-center gap-1.5">
            <label className="sr-only" htmlFor="pine-script-select">{t("charts.studio.scriptLabel")}</label>
            <select
              id="pine-script-select"
              className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1.5 text-xs"
              value={activeId ?? ""}
              onChange={(event) => {
                const next = scripts.find((script) => script.id === event.target.value) ?? null;
                selectScript(next);
              }}
            >
              <option value="">{t("charts.studio.unsavedScript")}</option>
              {scripts.map((script) => (
                <option key={script.id} value={script.id}>{script.name}</option>
              ))}
            </select>
            <button type="button" className={buttonClass} onClick={onNew} title={t("charts.studio.newScript")} aria-label={t("charts.studio.newScript")}><Plus size={12} /></button>
            <button type="button" className={buttonClass} onClick={onDuplicate} disabled={!active} title={t("charts.studio.duplicate")} aria-label={t("charts.studio.duplicate")}><Copy size={12} /></button>
            <button type="button" className={buttonClass} onClick={onDelete} disabled={!active} title={t("charts.studio.delete")} aria-label={t("charts.studio.delete")}><Trash2 size={12} /></button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
            <span className="rounded border border-border px-1.5 py-0.5">
              {isStrategyCode(code) ? t("charts.studio.strategy") : t("charts.studio.indicator")}
            </span>
            {dirty && active && <span>{t("charts.studio.unsavedChanges")}</span>}
            {!dirty && notice && <span role="status">{notice}</span>}
          </div>

          <textarea
            aria-label={t("charts.tools.pineEditor")}
            className="min-h-56 w-full flex-1 resize-y rounded border border-border bg-card p-3 font-mono text-xs leading-relaxed text-foreground outline-none focus:ring-1 focus:ring-ring"
            spellCheck={false}
            value={code}
            onChange={(event) => { setCode(event.target.value); setNotice(""); }}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                void onRun();
              }
            }}
          />

          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={buttonClass} onClick={() => void onRun()} disabled={busy}>
              {active && running.some((item) => item.id === activeChartId)
                ? t("charts.studio.updateScript")
                : t("charts.tools.runScript")}
            </button>
            <button type="button" className={buttonClass} onClick={onSave} disabled={!active || !dirty}>
              <Save size={12} /> {t("charts.studio.save")}
            </button>
            <button type="button" className={buttonClass} onClick={onRemoveFromChart} disabled={!active}>
              <Square size={12} /> {t("charts.studio.removeFromChart")}
            </button>
          </div>

          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t("charts.tools.pineHelp")}</p>
          <p className="text-[10px] leading-relaxed text-muted-foreground">{t("charts.tools.pinetsLicense")}</p>
        </section>
      )}

      {tab === "library" && (
        <section className="min-h-0 flex-1 overflow-y-auto p-3" aria-label={t("charts.tools.library")}>
          <input
            className={`${inputClass} mb-3`}
            type="search"
            aria-label={t("charts.tools.searchIndicators")}
            placeholder={t("charts.tools.searchIndicators")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ul className="space-y-2">
            {library.map((item) => (
              <li key={item.id} className="rounded-md border border-border p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-medium">{item.name}</h3>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{item.category}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() => {
                        if (active) {
                          setScripts((current) => saveScript(current, { ...active, code: item.script }));
                          setCode(item.script);
                        } else {
                          const created = createScript(scripts, item.script);
                          setScripts((current) => [created, ...current]);
                          selectScript(created);
                          setCode(item.script);
                        }
                        setTab("editor");
                      }}
                    >
                      {t("charts.studio.openInEditor")}
                    </button>
                    <button type="button" className={buttonClass} onClick={() => onAddLibraryEntry(item)}>
                      {t("charts.studio.addToChart")}
                    </button>
                  </div>
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{item.description}</p>
              </li>
            ))}
          </ul>
          {library.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">{t("charts.tools.noIndicators")}</p>}
          <div className="mt-4 border-t border-border pt-3 text-[10px] leading-relaxed text-muted-foreground">
            {t("charts.tools.luxalgoAttribution")}{" "}
            <a className="inline-flex items-center gap-1 text-foreground underline underline-offset-2" href="https://www.luxalgo.com/library/" target="_blank" rel="noreferrer">
              LuxAlgo Library <ExternalLink size={10} />
            </a>
          </div>
        </section>
      )}

      {tab === "chart" && (
        <section className="min-h-0 flex-1 overflow-y-auto p-3" aria-label={t("charts.studio.chartTab")}>
          {strategyRun?.strategy && (
            <div className="mb-3 rounded-md border border-border p-3 text-xs">
              <h3 className="mb-1 text-[11px] font-semibold">{strategyRun.title}</h3>
              <dl className="space-y-1">
                {([
                  ["charts.studio.equity", numberFormat.format(strategyRun.strategy.equity)],
                  ["charts.studio.netPnl", numberFormat.format(strategyRun.strategy.netPnl)],
                  ["charts.studio.openPnl", numberFormat.format(strategyRun.strategy.openPnl)],
                  ["charts.studio.position", strategyRun.strategy.position === 0 ? t("charts.studio.flat") : String(strategyRun.strategy.position)],
                ] as const).map(([key, value]) => (
                  <div key={key} className="flex justify-between text-muted-foreground">
                    <dt>{t(key)}</dt>
                    <dd className="text-foreground">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <h3 className="mb-2 text-[11px] font-semibold">{t("charts.studio.chartScripts")}</h3>
          {running.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">{t("charts.studio.noChartScripts")}</p>
          ) : (
            <ul className="space-y-1.5">
              {running.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5 text-xs">
                  <span className="min-w-0 truncate">
                    {item.title}
                    {item.strategy && <span className="ml-1 text-[10px] text-muted-foreground">({t("charts.studio.strategy")})</span>}
                  </span>
                  <span className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      className={buttonClass}
                      aria-label={item.visible ? t("charts.studio.hideScript") : t("charts.studio.showScript")}
                      onClick={() => {
                        context.chart.indicators().find((handle) => handle.id === item.id)?.setVisible(!item.visible);
                        refresh();
                      }}
                    >
                      {item.visible ? t("charts.studio.hide") : t("charts.studio.show")}
                    </button>
                    <button
                      type="button"
                      className={buttonClass}
                      aria-label={t("charts.studio.removeScript")}
                      onClick={() => {
                        context.chart.indicators().find((handle) => handle.id === item.id)?.remove();
                        refresh();
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {tab === "plan" && (
        <section className="min-h-0 flex-1 overflow-y-auto p-3" aria-label={t("charts.tools.tradePlan")}>
          <h3 className="mb-2 text-xs font-semibold">{t("charts.tools.tradePlan")}</h3>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.entry")}<input className={inputClass} type="number" value={entry} onChange={(event) => setEntry(event.target.value)} /></label>
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.stopPrice")}<input className={inputClass} type="number" value={stop} onChange={(event) => setStop(event.target.value)} /></label>
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.target")}<input className={inputClass} type="number" value={target} onChange={(event) => setTarget(event.target.value)} /></label>
            <label className="space-y-1 text-[11px] text-muted-foreground">{t("charts.tools.quantity")}<input className={inputClass} type="number" min="0" step="any" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          </div>
          <div className="mt-3 rounded-md border border-border p-3 text-xs">
            <div className="flex justify-between py-1 text-muted-foreground"><span>{t("charts.tools.replayPrice")}</span><strong className="text-foreground">{price === null ? "—" : <Price value={price} />}</strong></div>
            {metrics ? (
              <>
                <div className="flex justify-between py-1"><span>{t("charts.tools.openPnl")}</span><strong className={metrics.pnl >= 0 ? "text-success" : "text-destructive"}>{metrics.pnl >= 0 ? "+" : ""}<Price value={metrics.pnl} /></strong></div>
                <div className="flex justify-between py-1 text-muted-foreground"><span>{t("charts.tools.maxRisk")}</span><strong className="text-foreground"><Price value={metrics.risk} /></strong></div>
                <div className="flex justify-between py-1 text-muted-foreground"><span>{t("charts.tools.rewardRisk")}</span><strong className="text-foreground">{metrics.rewardRisk.toFixed(2)}R</strong></div>
              </>
            ) : (
              <p className="pt-2 text-[11px] text-muted-foreground">{t("charts.tools.validLongPlan")}</p>
            )}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">{t("charts.tools.manualOnly")}</p>
        </section>
      )}
    </div>
  );
}
