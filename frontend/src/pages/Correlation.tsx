import i18n from '@/i18n';
import { useEffect, useRef, useState } from "react";
import { AlertCircle, BarChart3, Loader2, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { CorrelationMatrix } from "@/components/charts/CorrelationMatrix";
import { PageHeader } from "@/components/layout/PageHeader";
import { RegimeTimeline } from "@/components/charts/RegimeTimeline";
import { api, type CorrelationAnalysisResponse } from "@/lib/api";
import { useAnalysisState } from "@/hooks/useAnalysisState";
import { shannon } from "@/lib/shannon";
import { ShannonPortfolio } from "@/components/charts/ShannonPortfolio";

const WINDOWS = [30, 60, 90, 180, 365] as const;

const SEGMENT_ACTIVE = "bg-brand/10 text-brand";
const SEGMENT_IDLE = "text-muted-foreground hover:bg-muted/70 hover:text-foreground";

export function Correlation() {
  const [tab, setTab] = useState("correlation");
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let controller: AbortController;
    function refresh() {
      controller?.abort();
      const signal = (controller = new AbortController()).signal;
      shannon.status(signal).then(status => update(status.configured)).catch(() => update(false));
      function update(enabled: boolean) {
        if (signal.aborted) return;
        setAvailable(enabled);
        if (!enabled) setTab("correlation");
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return <>
    {available && <div className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6">
      <div
        role="tablist"
        aria-label={i18n.t("correlation.title")}
        className="inline-flex gap-1 rounded-xl border border-border/60 bg-card p-1 shadow-sm"
      >
        {[["correlation", i18n.t("correlation.title")], ["shannon", i18n.t("gildata.shannon")]].map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              "min-h-10 rounded-lg px-4 py-2 text-sm font-medium transition-colors duration-150 ease-out",
              tab === key ? SEGMENT_ACTIVE : SEGMENT_IDLE,
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>}
    <div hidden={tab !== "correlation"}><CorrelationAnalysis /></div>
    {tab === "shannon" && <div className="mx-auto max-w-5xl p-6"><ShannonPortfolio /></div>}
  </>;
}

function CorrelationAnalysis() {
  const [draft, setDraft] = useAnalysisState("correlation", {
    codes: "000001.SZ,600519.SH,000858.SZ,601318.SH", days: 90,
    method: "pearson" as "pearson" | "spearman", showRegime: false,
    result: null as CorrelationAnalysisResponse | null, resultQuery: "", computedAt: "",
  });
  const { codes, days, method, showRegime, result, resultQuery, computedAt } = draft;
  const setCodes = (codes: string) => setDraft((d) => ({ ...d, codes }));
  const setDays = (days: number) => setDraft((d) => ({ ...d, days }));
  const setMethod = (method: "pearson" | "spearman") => setDraft((d) => ({ ...d, method }));
  const setShowRegime = (showRegime: boolean) => setDraft((d) => ({ ...d, showRegime }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const labels = result?.correlation?.labels ?? [];
  const matrix = result?.correlation?.matrix ?? [];
  const regime = result?.regime ?? null;
  const requestGeneration = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const parsedCodes = codes.split(/[,;\s，；]+/).map((code) => code.trim().toUpperCase()).filter(Boolean);
  const uniqueCodes = new Set(parsedCodes.map((code) => code.replace(/\.US$/, "")));
  const inputValid = parsedCodes.length >= 2 && parsedCodes.length <= 20 && uniqueCodes.size === parsedCodes.length;
  const query = JSON.stringify({ codes: parsedCodes.join(","), days, method, showRegime });
  const fresh = resultQuery === query;
  useEffect(() => () => { requestGeneration.current += 1; controller.current?.abort(); }, []);

  const invalidateResult = () => {
    requestGeneration.current += 1;
    controller.current?.abort();
    setError(null);
    setLoading(false);
  };

  const compute = async () => {
    if (!inputValid) return;
    controller.current?.abort();
    const pending = new AbortController();
    controller.current = pending;
    const generation = ++requestGeneration.current;
    setError(null);
    setLoading(true);
    try {
      const response = await api.getCorrelationAnalysis(parsedCodes.join(","), days, method, showRegime, pending.signal);
      if (requestGeneration.current === generation) {
        setDraft((d) => ({ ...d, result: response, resultQuery: query, computedAt: new Date().toISOString() }));
      }
    } catch (e) {
      if (!pending.signal.aborted && requestGeneration.current === generation) {
        setError(e instanceof Error ? e.message : i18n.t("correlation.failedToCompute"));
      }
    } finally {
      if (requestGeneration.current === generation) setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
        icon={BarChart3}
        title={i18n.t("correlation.title")}
        description={i18n.t("navigation.descriptions.correlation")}
      />

      {/* Controls */}
      <section className="flex flex-col rounded-xl border border-border/60 bg-card shadow-sm">
        <div className="flex flex-col gap-1.5 p-4 sm:p-5">
          <label htmlFor="correlation-codes" className="text-sm font-medium">{i18n.t("correlation.assetCodes")}</label>
          <input
            id="correlation-codes"
            type="text"
            value={codes}
            onChange={(e) => {
              invalidateResult();
              setCodes(e.target.value);
            }}
            placeholder="000001.SZ,600519.SH,000858.SZ"
            className="w-full rounded-lg border border-border/60 bg-background px-3 py-2 text-sm transition-colors duration-150 focus-visible:border-brand/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/20"
          />
          <p className="text-xs text-muted-foreground">
            {i18n.t("correlation.assetCodesHint")}
          </p>
        </div>

        <div className="grid gap-4 border-t border-border/60 p-4 sm:grid-cols-2 sm:p-5">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{i18n.t("analysis.windowObservations")}</span>
            <div className="inline-flex flex-wrap gap-1 self-start rounded-lg border border-border/60 bg-muted/30 p-1">
              {WINDOWS.map((w) => (
                <button
                  key={w}
                  aria-pressed={days === w}
                  onClick={() => {
                    invalidateResult();
                    setDays(w);
                  }}
                  className={cn(
                    "min-h-9 rounded-md px-2.5 py-1 text-sm tabular-nums transition-colors duration-150 ease-out",
                    days === w ? SEGMENT_ACTIVE : SEGMENT_IDLE,
                  )}
                >
                  {w}d
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{i18n.t("correlation.method")}</span>
            <div className="inline-flex flex-wrap gap-1 self-start rounded-lg border border-border/60 bg-muted/30 p-1">
              {(["pearson", "spearman"] as const).map((m) => (
                <button
                  key={m}
                  aria-pressed={method === m}
                  onClick={() => {
                    invalidateResult();
                    setMethod(m);
                  }}
                  className={cn(
                    "min-h-9 rounded-md px-2.5 py-1 text-sm transition-colors duration-150 ease-out",
                    method === m ? SEGMENT_ACTIVE : SEGMENT_IDLE,
                  )}
                >
                  {i18n.t(`correlation.method_${m}`)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-border/60 p-4 sm:p-5">
          <div className="flex flex-col gap-1.5">
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={showRegime}
                onChange={(e) => {
                  invalidateResult();
                  setShowRegime(e.target.checked);
                }}
                className="h-4 w-4 accent-[var(--brand)]"
              />
              {i18n.t("correlation.regimeTimeline")}
            </label>
            {showRegime && (
              <p className="pl-6 text-xs text-muted-foreground">
                {i18n.t("correlation.regimeTimelineHint")}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              onClick={compute}
              disabled={loading || !inputValid}
              className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading
                ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                : <Play className="h-4 w-4" aria-hidden />}
              {loading ? i18n.t("correlation.loading") : i18n.t("correlation.compute")}
            </button>
            {!inputValid && (
              <p role="alert" className="flex items-start gap-1.5 text-sm text-warning">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {i18n.t("analysis.assetsValidation")}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Error */}
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      {result && <div className="space-y-3 rounded-xl border border-border/60 bg-card p-4 text-sm shadow-sm" role="status">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
            fresh ? "bg-success/10 text-success" : "bg-warning/10 text-warning",
          )}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
            {fresh ? i18n.t("analysis.updated") : i18n.t("analysis.previousResult")}
          </span>
          <span className="text-xs text-muted-foreground">
            {i18n.t("analysis.lastComputed", { time: new Date(computedAt).toLocaleTimeString() })}
          </span>
        </div>
        <p className="text-muted-foreground">{i18n.t("analysis.coverage", { count: result.coverage.observations, start: result.coverage.first_date ?? "–", end: result.coverage.last_date ?? "–" })}</p>
        <p className="text-xs">{i18n.t("analysis.usedAssets", { assets: labels.join(", ") || "–" })}</p>
        {result.coverage.missing.length > 0 && <p className="text-warning">{i18n.t("analysis.missingAssets", { assets: result.coverage.missing.join(", ") })}</p>}
        {result.coverage.missing.map((code) => <p key={code} className="text-xs text-muted-foreground">{code}: {result.coverage.diagnostics[code]?.attempts.map((a) => `${a.source}: ${i18n.t(`analysis.${a.reason}`)}`).join("; ")}</p>)}
        {Object.entries(result.errors).map(([section, message]) => <p role="alert" key={section} className="text-danger">{i18n.t(section === "regime" ? "correlation.regimeTimeline" : "correlation.title")}: {message}</p>)}
        {regime && <p className="text-xs text-muted-foreground">{i18n.t("analysis.regimeMethod")}</p>}
      </div>}

      {/* Regime timeline (above the matrix when enabled) */}
      {regime && <RegimeTimeline data={regime} height={260} />}

      {/* Chart */}
      {labels.length > 0 && <CorrelationMatrix labels={labels} matrix={matrix} height={520} />}
    </div>
  );
}
