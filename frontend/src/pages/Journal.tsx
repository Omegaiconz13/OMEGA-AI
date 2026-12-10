import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Database,
  Download,
  FileQuestion,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { usePageMeta } from "@/hooks/usePageMeta";
import { buildRoundTrips, computeOverview, type Execution as CoreExecution } from "@/lib/journal";
import {
  addJournalExecutions,
  clearJournalExecutions,
  deleteJournalEntry,
  deleteJournalExecution,
  listJournalEntries,
  listJournalExecutions,
  saveJournalEntry,
  type JournalEntry,
  type JournalExecution,
} from "@/lib/journalApi";
import { demoExecutions, executionsToCsv, parseExecutionsCsv } from "@/lib/journalCsv";
import { cn } from "@/lib/utils";

const fmtMoney = (v: number, currency = "USD") =>
  new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(v);
const fmtPct = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `${(v * 100).toFixed(1)}%`;
const fmtNum = (v: number | null | undefined, digits = 2) =>
  v === null || v === undefined ? "—" : v.toFixed(digits);

export function Journal() {
  const { t } = useTranslation();
  usePageMeta("Trade journal", "Every fill in one ledger: round trips, metrics and a daily journal the agent can read.");

  const [executions, setExecutions] = useState<JournalExecution[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Add-fill form
  const [form, setForm] = useState({ symbol: "", side: "buy", quantity: "", price: "", fee: "", when: "" });
  // Daily entry editor
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entryBody, setEntryBody] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [rows, notes] = await Promise.all([listJournalExecutions(), listJournalEntries()]);
      setExecutions(rows);
      setEntries(notes);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("journal.loadError"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const trades = useMemo(() => buildRoundTrips(
    executions.map((r): CoreExecution => ({
      id: r.id,
      accountId: r.account_id,
      symbol: r.symbol,
      side: r.side,
      quantity: r.quantity,
      price: r.price,
      fee: r.fee,
      executedAt: r.executed_at,
      assetClass: (r.asset_class as CoreExecution["assetClass"]) ?? undefined,
      source: r.source as CoreExecution["source"],
    })),
  ), [executions]);

  const overview = useMemo(() => computeOverview(trades), [trades]);
  const m = overview.metrics;
  const closedSorted = useMemo(
    () => [...trades].filter((tr) => tr.status !== "open")
      .sort((a, b) => Date.parse(b.closedAt ?? "") - Date.parse(a.closedAt ?? "")),
    [trades],
  );
  const openTrades = useMemo(() => trades.filter((tr) => tr.status === "open"), [trades]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await action(); } catch (err) {
      setError(err instanceof Error ? err.message : t("journal.loadError"));
    } finally { setBusy(false); }
  }

  const onImport = (file: File) => run(async () => {
    const text = await file.text();
    let parsed;
    try { parsed = parseExecutionsCsv(text); } catch {
      setImportNote(t("journal.importError"));
      return;
    }
    if (parsed.items.length === 0) {
      setImportNote(t("journal.importError"));
      return;
    }
    const { added } = await addJournalExecutions(parsed.items);
    setImportNote(t("journal.imported", { count: added, skipped: parsed.skipped }));
    await load();
  });

  const onDemo = () => run(async () => {
    await addJournalExecutions(demoExecutions());
    setImportNote(null);
    await load();
  });

  const onAddFill = () => run(async () => {
    const when = form.when ? new Date(form.when).toISOString() : new Date().toISOString();
    await addJournalExecutions([{
      symbol: form.symbol.trim().toUpperCase(),
      side: form.side as "buy" | "sell",
      quantity: Number(form.quantity),
      price: Number(form.price),
      fee: Number(form.fee || 0),
      executedAt: when,
      source: "manual",
    }]);
    setForm({ symbol: "", side: "buy", quantity: "", price: "", fee: "", when: "" });
    await load();
  });

  const onExport = () => {
    const blob = new Blob([executionsToCsv(executions)], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "trade-journal.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const onClear = () => run(async () => {
    if (!window.confirm(t("journal.confirmClear"))) return;
    await clearJournalExecutions();
    await load();
  });

  const onSaveEntry = () => run(async () => {
    if (!entryBody.trim()) return;
    await saveJournalEntry(entryDate, entryBody);
    setEntryBody("");
    await load();
  });

  const statusTone: Record<string, string> = {
    win: "text-success",
    loss: "text-danger",
    breakeven: "text-muted-foreground",
    open: "text-sky-500",
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <PageHeader
          title={t("journal.title")}
          description={t("journal.subtitle")}
          actions={
            <>
              <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border/70 bg-card px-3 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50" disabled={busy || executions.length === 0} onClick={onExport}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />{t("journal.exportCta")}
              </button>
              <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border/70 bg-card px-3 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50" disabled={busy} onClick={() => fileRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />{t("journal.importCta")}
              </button>
              <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50" disabled={busy} onClick={onDemo}>
                <Database className="h-3.5 w-3.5" aria-hidden="true" />{t("journal.demoCta")}
              </button>
            </>
          }
        >
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImport(file);
              e.target.value = "";
            }}
          />
          {importNote && <p className="text-[13px] text-muted-foreground">{importNote}</p>}
          {error && <p className="text-[13px] text-destructive">{error}</p>}
        </PageHeader>

        {loading ? (
          <p className="py-20 text-center text-sm text-muted-foreground">{t("journal.loading")}</p>
        ) : executions.length === 0 ? (
          <EmptyState onDemo={onDemo} busy={busy} />
        ) : (
          <>
            {/* Metrics */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Metric label={t("journal.metricNetPnl")} value={fmtMoney(m.netPnl)} tone={m.netPnl > 0 ? "text-success" : m.netPnl < 0 ? "text-danger" : undefined} />
              <Metric label={t("journal.metricWinRate")} value={fmtPct(m.winRate)} />
              <Metric label={t("journal.metricProfitFactor")} value={m.profitFactorIsInfinite ? "∞" : fmtNum(m.profitFactor)} />
              <Metric label={t("journal.metricExpectancy")} value={m.expectancy === null ? "—" : fmtMoney(m.expectancy)} />
              <Metric label={t("journal.metricMaxDd")} value={fmtMoney(-m.maxDrawdown)} tone={m.maxDrawdown > 0 ? "text-danger" : undefined} />
              <Metric label={t("journal.metricTrades")} value={`${m.closedTrades} / ${m.totalTrades}`} />
            </div>

            {/* Equity curve */}
            <section className="rounded-xl border border-border/60 bg-card p-4">
              <h2 className="text-[13px] font-medium text-muted-foreground">{t("journal.equityTitle")}</h2>
              <EquityCurve points={overview.equity} />
            </section>

            {/* Round trips */}
            <section className="rounded-xl border border-border/60 bg-card">
              <header className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                <h2 className="text-sm font-medium">{t("journal.roundTripsTitle")}</h2>
                <span className="text-xs text-muted-foreground">{closedSorted.length} / {trades.length}</span>
              </header>
              <Table
                numeric={[2, 3, 4, 7, 8]}
                head={[t("journal.colSymbol"), t("journal.colSide"), t("journal.colQty"), t("journal.colEntry"), t("journal.colExit"), t("journal.colDate"), t("journal.colHold"), t("journal.colNet"), t("journal.colReturn"), t("journal.colStatus")]}
              >
                {closedSorted.slice(0, 30).map((tr) => (
                  <tr key={tr.key} className="border-t border-border/40">
                    <Td mono>{tr.symbol}</Td>
                    <Td>{tr.direction}</Td>
                    <Td mono end>{fmtNum(tr.quantity, 0)}</Td>
                    <Td mono end>{fmtNum(tr.avgEntry)}</Td>
                    <Td mono end>{tr.avgExit === undefined ? "—" : fmtNum(tr.avgExit)}</Td>
                    <Td mono>{(tr.closedAt ?? "").slice(0, 10)}</Td>
                    <Td mono>{tr.durationMs === undefined ? "—" : `${Math.round(tr.durationMs / 86400000)}d`}</Td>
                    <Td mono end tone={tr.netPnl > 0 ? "text-success" : tr.netPnl < 0 ? "text-danger" : undefined}>{fmtMoney(tr.netPnl)}</Td>
                    <Td mono end>{fmtPct(tr.avgEntry && tr.quantity ? tr.netPnl / (tr.avgEntry * tr.quantity) : null)}</Td>
                    <Td><span className={cn("text-xs font-medium", statusTone[tr.status])}>{t(`journal.status_${tr.status}`)}</span></Td>
                  </tr>
                ))}
              </Table>
              {openTrades.length > 0 && (
                <p className="border-t border-border/40 px-4 py-2.5 text-xs text-muted-foreground">
                  {t("journal.openNote", { count: openTrades.length })}
                </p>
              )}
            </section>

            {/* Executions */}
            <section className="rounded-xl border border-border/60 bg-card">
              <header className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                <h2 className="text-sm font-medium">{t("journal.executionsTitle")}</h2>
                <button type="button" className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={onClear}>
                  <Trash2 className="h-3 w-3" aria-hidden="true" />{t("journal.clearCta")}
                </button>
              </header>
              <AddFillForm form={form} setForm={setForm} onSubmit={onAddFill} busy={busy} />
              <Table
                numeric={[3, 4, 5]}
                head={[t("journal.colTime"), t("journal.colSymbol"), t("journal.colSide"), t("journal.colQty"), t("journal.colPrice"), t("journal.colFee"), t("journal.colSource"), ""]}
              >
                {[...executions].sort((a, b) => b.executed_at.localeCompare(a.executed_at)).slice(0, 40).map((r) => (
                  <tr key={r.id} className="border-t border-border/40">
                    <Td mono>{r.executed_at.slice(0, 16).replace("T", " ")}</Td>
                    <Td mono>{r.symbol}</Td>
                    <Td>{t(`journal.${r.side}`)}</Td>
                    <Td mono end>{fmtNum(r.quantity, 0)}</Td>
                    <Td mono end>{fmtNum(r.price)}</Td>
                    <Td mono end>{fmtNum(r.fee)}</Td>
                    <Td><span className="text-xs text-muted-foreground">{r.source}</span></Td>
                    <Td>
                      <button
                        type="button"
                        aria-label={`${t("journal.deleteCta")} ${r.symbol} ${r.executed_at}`}
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                        disabled={busy}
                        onClick={() => run(async () => { await deleteJournalExecution(r.id); await load(); })}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </Td>
                  </tr>
                ))}
              </Table>
            </section>

            {/* Daily journal */}
            <section className="rounded-xl border border-border/60 bg-card">
              <header className="border-b border-border/60 px-4 py-3">
                <h2 className="text-sm font-medium">{t("journal.entriesTitle")}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{t("journal.entriesHint")}</p>
              </header>
              <div className="flex flex-col gap-3 p-4 sm:flex-row">
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="h-9 rounded-md border border-border/70 bg-background px-2 text-sm"
                  aria-label={t("journal.colDate")}
                />
                <textarea
                  value={entryBody}
                  onChange={(e) => setEntryBody(e.target.value)}
                  placeholder={t("journal.entryPlaceholder")}
                  rows={2}
                  className="min-h-9 flex-1 resize-y rounded-md border border-border/70 bg-background px-3 py-2 text-sm"
                />
                <button type="button" className="inline-flex h-9 items-center gap-1.5 self-start rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50" disabled={busy || !entryBody.trim()} onClick={onSaveEntry}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />{t("journal.saveEntry")}
                </button>
              </div>
              <ul className="divide-y divide-border/40 border-t border-border/40">
                {entries.map((entry) => (
                  <li key={entry.date} className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-0.5 font-mono text-xs text-muted-foreground">{entry.date}</span>
                    <p className="min-w-0 flex-1 whitespace-pre-wrap text-sm">{entry.body}</p>
                    <button
                      type="button"
                      aria-label={`${t("journal.deleteCta")} ${entry.date}`}
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                      disabled={busy}
                      onClick={() => run(async () => { await deleteJournalEntry(entry.date); await load(); })}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function EmptyState({ onDemo, busy }: { onDemo: () => void; busy: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-5 rounded-xl border border-border/60 bg-card px-6 py-16 text-center">
      <span className="grid size-11 place-items-center rounded-full border border-border/60 bg-background">
        <FileQuestion className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-base font-medium">{t("journal.emptyTitle")}</h2>
        <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">{t("journal.emptyBody")}</p>
      </div>
      <button type="button" className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50" disabled={busy} onClick={onDemo}>
        <Database className="h-3.5 w-3.5" aria-hidden="true" />{t("journal.demoCta")}
      </button>
    </div>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card p-3">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-mono text-[17px]", tone)}>{value}</p>
    </div>
  );
}

function EquityCurve({ points }: { points: { t: string; cumNetPnl: number }[] }) {
  if (points.length < 2) {
    return <p className="py-8 text-center text-xs text-muted-foreground">—</p>;
  }
  const values = points.map((p) => p.cumNetPnl);
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  const W = 600, H = 120, pad = 4;
  const coords = points.map((p, i) => {
    const x = pad + (i / (points.length - 1)) * (W - 2 * pad);
    const y = H - pad - ((p.cumNetPnl - min) / span) * (H - 2 * pad);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const zeroY = H - pad - ((0 - min) / span) * (H - 2 * pad);
  const positive = values[values.length - 1] >= 0;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-auto w-full" role="img" aria-label="Equity curve">
      <line x1={pad} y1={zeroY} x2={W - pad} y2={zeroY} stroke="currentColor" strokeDasharray="3 4" className="text-border" />
      <polyline points={coords.join(" ")} fill="none" strokeWidth="2" strokeLinejoin="round" className={positive ? "stroke-success" : "stroke-danger"} />
    </svg>
  );
}

function Table({ head, numeric = [], children }: { head: string[]; numeric?: number[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-[11.5px] text-muted-foreground">
            {head.map((h, i) => (
              <th key={i} className={cn("px-4 py-2 font-medium", numeric.includes(i) ? "text-end" : "text-start")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Td({ children, mono, end, tone, className }: { children: React.ReactNode; mono?: boolean; end?: boolean; tone?: string; className?: string }) {
  return <td className={cn("px-4 py-2 align-middle", mono && "font-mono text-[12.5px] tabular-nums", end && "text-end", tone, className)}>{children}</td>;
}

function AddFillForm({ form, setForm, onSubmit, busy }: {
  form: { symbol: string; side: string; quantity: string; price: string; fee: string; when: string };
  setForm: (f: { symbol: string; side: string; quantity: string; price: string; fee: string; when: string }) => void;
  onSubmit: () => void;
  busy: boolean;
}) {
  const { t } = useTranslation();
  const field = "h-9 rounded-md border border-border/70 bg-background px-2 text-sm";
  const valid = form.symbol.trim() && Number(form.quantity) > 0 && Number(form.price) > 0;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border/40 px-4 py-3">
      <input className={cn(field, "w-24")} placeholder={t("journal.colSymbol")} value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value })} aria-label={t("journal.colSymbol")} />
      <select className={field} value={form.side} onChange={(e) => setForm({ ...form, side: e.target.value })} aria-label={t("journal.colSide")}>
        <option value="buy">{t("journal.buy")}</option>
        <option value="sell">{t("journal.sell")}</option>
      </select>
      <input className={cn(field, "w-20")} type="number" min="0" placeholder={t("journal.colQty")} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} aria-label={t("journal.colQty")} />
      <input className={cn(field, "w-24")} type="number" min="0" step="any" placeholder={t("journal.colPrice")} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} aria-label={t("journal.colPrice")} />
      <input className={cn(field, "w-20")} type="number" min="0" step="any" placeholder={t("journal.colFee")} value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} aria-label={t("journal.colFee")} />
      <input className={cn(field, "w-52")} type="datetime-local" value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} aria-label={t("journal.colTime")} />
      <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50" disabled={busy || !valid} onClick={onSubmit}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />{t("journal.addCta")}
      </button>
    </div>
  );
}
