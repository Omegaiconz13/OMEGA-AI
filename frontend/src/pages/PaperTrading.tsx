import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, FlaskConical, Loader2, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { cn } from "@/lib/utils";
import {
  paperApi,
  type PaperAccount,
  type PaperOrder,
  type PaperPosition,
  type PaperResult,
} from "@/lib/api";

const field =
  "w-full rounded-lg border border-border/70 bg-background px-3 py-2 text-sm text-foreground transition-colors duration-150 ease-out focus:border-brand/50 focus:outline-none focus:ring-2 focus:ring-brand/25 disabled:opacity-60";
const button =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-border/70 bg-background px-3 text-sm font-medium text-foreground transition-colors duration-150 ease-out hover:bg-muted/70 disabled:opacity-50 md:min-h-9";
const panel = "rounded-xl border border-border/60 bg-card p-4 shadow-sm sm:p-5";
const submitButton =
  "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity duration-150 ease-out hover:opacity-90 disabled:opacity-50 sm:w-auto";

const SEGMENT_ACTIVE = "bg-brand/10 text-brand";
const SEGMENT_IDLE =
  "text-muted-foreground hover:bg-muted/70 hover:text-foreground";

const ORDER_LABELS = [
  "date",
  "symbol",
  "side",
  "quantity",
  "price",
  "fee",
] as const;

export function PaperTrading() {
  const { t } = useTranslation();
  const [accounts, setAccounts] = useState<PaperAccount[]>([]);
  const [selected, setSelected] = useState("");
  const [label, setLabel] = useState("");
  const [market, setMarket] = useState("us");
  const [start, setStart] = useState("today");
  const [cash, setCash] = useState("100000");
  const [positions, setPositions] = useState<PaperPosition[]>([]);
  const [orders, setOrders] = useState<PaperOrder[]>([]);
  const [mode, setMode] = useState("orders");
  const [strategy, setStrategy] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<PaperResult | null>(null);
  const [history, setHistory] = useState<PaperResult[]>([]);
  const account = accounts.find((a) => a.id === selected);
  const currency =
    account?.currency ?? { cn_a: "CNY", hk: "HKD", us: "USD" }[market];

  useEffect(() => {
    let active = true;
    paperApi
      .list()
      .then((items) => {
        if (active) setAccounts(items);
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    setHistory([]);
    setResult(null);
    setNotice("");
    setOrders([]);
    setDate("");
    if (selected)
      paperApi
        .history(selected)
        .then((items) => {
          if (active) setHistory(items);
        })
        .catch((e: Error) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [selected]);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await paperApi.create({
        label,
        market,
        start,
        account_state: { cash: Number(cash), positions },
      });
      setAccounts((items) => [created, ...items]);
      setSelected(created.id);
      setLabel("");
      setPositions([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function advance(event: FormEvent) {
    event.preventDefault();
    if (!account) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const reply = await paperApi.advance(account.id, {
        expected_revision: account.revision,
        to_date: date,
        ...(mode === "strategy" ? { strategy_path: strategy } : { orders }),
      });
      setAccounts((items) =>
        items.map((a) => (a.id === reply.account.id ? reply.account : a)),
      );
      setResult(reply.result);
      setNotice(t(reply.committed ? "paper.saved" : "paper.notSaved"));
      if (reply.committed) setHistory((items) => [...items, reply.result]);
    } catch (e) {
      setError((e as Error).message);
      // A timed-out request may have committed. Reload before any explicit retry.
      try {
        setAccounts(await paperApi.list());
      } catch {
        /* The original error stays visible. */
      }
    } finally {
      setBusy(false);
    }
  }
  const shown = result ?? account?.last_result;
  const number = (value: number) =>
    value.toLocaleString(undefined, { maximumFractionDigits: 4 });
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-8">
      <PageHeader
        icon={FlaskConical}
        title={t("paper.title")}
        description={t("paper.description")}
      />
      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p className="min-w-0 break-words">{error}</p>
        </div>
      )}
      <div
        className={
          accounts.length
            ? "grid gap-6 lg:grid-cols-[minmax(260px,1fr)_2fr]"
            : "space-y-6"
        }
      >
        {accounts.length > 0 && (
          <aside className="space-y-4">
            <section className={panel}>
              <label className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t("paper.accounts")}
                <select
                  className={`${field} mt-2`}
                  value={selected}
                  disabled={busy}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">{t("paper.newAccount")}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label} · {a.currency}
                    </option>
                  ))}
                </select>
              </label>
              {account && (
                <>
                  <div className="mt-4 rounded-lg border border-border/60 bg-background/60 p-3">
                    <p className="text-xs text-muted-foreground">
                      {t("paper.cash")} ·{" "}
                      {t("paper.eligible", { date: account.start_on })}
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {number(account.account_state.cash)}{" "}
                      <span className="text-sm font-normal text-muted-foreground">
                        {currency}
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {account.last_date ?? t("paper.pending")}
                    </p>
                  </div>
                  {account.account_state.positions.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {t("paper.initialPositions")}
                      </p>
                      <ul className="mt-2 divide-y divide-border/60">
                        {account.account_state.positions.map((p) => (
                          <li
                            key={p.symbol}
                            className="flex items-center justify-between gap-2 py-2 text-sm tabular-nums"
                          >
                            <span className="font-mono">{p.symbol}</span>
                            <span className="text-muted-foreground">
                              {number(p.qty)} × {number(p.avg_cost)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </section>
          </aside>
        )}
        <main className="min-w-0 space-y-5">
          {!account ? (
            <form onSubmit={create} className={`${panel} space-y-4`}>
              <h2 className="text-base font-semibold">
                {t("paper.newAccount")}
              </h2>
              <label className="block text-sm font-medium text-foreground">
                {t("paper.label")}
                <input
                  className={`${field} mt-1`}
                  required
                  maxLength={80}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-foreground">
                  {t("paper.market")}
                  <select
                    className={`${field} mt-1`}
                    value={market}
                    onChange={(e) => setMarket(e.target.value)}
                  >
                    {(["us", "hk", "cn_a"] as const).map((m) => (
                      <option key={m} value={m}>
                        {t(`paper.${m}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-medium text-foreground">
                  {t("paper.start")}
                  <select
                    className={`${field} mt-1`}
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  >
                    <option value="today">{t("paper.today")}</option>
                    <option value="next_session">
                      {t("paper.nextSession")}
                    </option>
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium text-foreground">
                {t("paper.cash")} ({currency})
                <input
                  className={`${field} mt-1 tabular-nums`}
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={cash}
                  onChange={(e) => setCash(e.target.value)}
                />
              </label>
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t("paper.initialPositions")}
                </p>
                {positions.map((p, i) => (
                  <div
                    className="grid grid-cols-[2fr_1fr_1fr_auto] items-center gap-2"
                    key={i}
                  >
                    <input
                      aria-label={t("paper.symbol")}
                      placeholder={t("paper.symbol")}
                      className={`${field} font-mono`}
                      required
                      value={p.symbol}
                      onChange={(e) =>
                        setPositions((ps) =>
                          ps.map((v, j) =>
                            j === i ? { ...v, symbol: e.target.value } : v,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label={t("paper.quantity")}
                      className={`${field} tabular-nums`}
                      type="number"
                      min="0.00000001"
                      step="any"
                      required
                      value={p.qty}
                      onChange={(e) =>
                        setPositions((ps) =>
                          ps.map((v, j) =>
                            j === i ? { ...v, qty: Number(e.target.value) } : v,
                          ),
                        )
                      }
                    />
                    <input
                      aria-label={t("paper.cost")}
                      className={`${field} tabular-nums`}
                      type="number"
                      min="0.00000001"
                      step="any"
                      required
                      value={p.avg_cost}
                      onChange={(e) =>
                        setPositions((ps) =>
                          ps.map((v, j) =>
                            j === i
                              ? { ...v, avg_cost: Number(e.target.value) }
                              : v,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      className={`${button} w-10 px-0 text-muted-foreground hover:text-destructive`}
                      aria-label={t("paper.remove")}
                      onClick={() =>
                        setPositions((ps) => ps.filter((_, j) => j !== i))
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className={button}
                  onClick={() =>
                    setPositions((ps) => [
                      ...ps,
                      { symbol: "", qty: 1, avg_cost: 1 },
                    ])
                  }
                >
                  <Plus size={16} />
                  {t("paper.addPosition")}
                </button>
              </div>
              <button disabled={busy} className={submitButton}>
                {busy ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Plus size={16} aria-hidden="true" />
                )}
                {t(busy ? "paper.working" : "paper.create")}
              </button>
            </form>
          ) : (
            <form onSubmit={advance} className={`${panel} space-y-4`}>
              <div>
                <h2 className="text-base font-semibold">
                  {t("paper.advance")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("paper.executionNote")}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium text-foreground">
                  {t("paper.date")}
                  <input
                    type="date"
                    required
                    className={`${field} mt-1 tabular-nums`}
                    min={account.start_on}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
                <div className="text-sm font-medium text-foreground">
                  {t("paper.mode")}
                  <div
                    role="tablist"
                    aria-label={t("paper.mode")}
                    className="mt-1 inline-flex gap-1 rounded-lg border border-border/60 bg-background p-1"
                  >
                    {(["orders", "strategy"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        role="tab"
                        aria-selected={mode === m}
                        onClick={() => setMode(m)}
                        className={cn(
                          "min-h-8 rounded-md px-3 text-sm font-medium transition-colors duration-150 ease-out",
                          mode === m ? SEGMENT_ACTIVE : SEGMENT_IDLE,
                        )}
                      >
                        {t(`paper.${m}`)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {mode === "strategy" ? (
                <label className="block text-sm font-medium text-foreground">
                  {t("paper.strategyPath")}
                  <input
                    className={`${field} mt-1 font-mono`}
                    required
                    value={strategy}
                    onChange={(e) => setStrategy(e.target.value)}
                  />
                </label>
              ) : (
                <div className="space-y-2">
                  {orders.map((o, i) => (
                    <div
                      key={i}
                      className="grid grid-cols-[2fr_1fr_1fr_auto] items-center gap-2"
                    >
                      <input
                        aria-label={t("paper.symbol")}
                        placeholder={t("paper.symbol")}
                        className={`${field} font-mono`}
                        required
                        value={o.symbol}
                        onChange={(e) =>
                          setOrders((os) =>
                            os.map((v, j) =>
                              j === i ? { ...v, symbol: e.target.value } : v,
                            ),
                          )
                        }
                      />
                      <select
                        aria-label={t("paper.side")}
                        className={field}
                        value={o.side}
                        onChange={(e) =>
                          setOrders((os) =>
                            os.map((v, j) =>
                              j === i
                                ? {
                                    ...v,
                                    side: e.target.value as "buy" | "sell",
                                  }
                                : v,
                            ),
                          )
                        }
                      >
                        <option value="buy">{t("paper.buy")}</option>
                        <option value="sell">{t("paper.sell")}</option>
                      </select>
                      <input
                        aria-label={t("paper.quantity")}
                        type="number"
                        min="0.00000001"
                        step="any"
                        required
                        className={`${field} tabular-nums`}
                        value={o.qty}
                        onChange={(e) =>
                          setOrders((os) =>
                            os.map((v, j) =>
                              j === i
                                ? { ...v, qty: Number(e.target.value) }
                                : v,
                            ),
                          )
                        }
                      />
                      <button
                        type="button"
                        className={`${button} w-10 px-0 text-muted-foreground hover:text-destructive`}
                        aria-label={t("paper.remove")}
                        onClick={() =>
                          setOrders((os) => os.filter((_, j) => j !== i))
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className={button}
                    onClick={() =>
                      setOrders((os) => [
                        ...os,
                        { symbol: "", side: "buy", qty: 1 },
                      ])
                    }
                  >
                    <Plus size={16} />
                    {t("paper.addOrder")}
                  </button>
                  <p className="text-xs text-muted-foreground">
                    {t("paper.emptyOrders")}
                  </p>
                </div>
              )}
              <button disabled={busy} className={submitButton}>
                {busy ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <FlaskConical size={16} aria-hidden="true" />
                )}
                {t(busy ? "paper.working" : "paper.advance")}
              </button>
            </form>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
            >
              {notice}
            </p>
          )}
          {shown && (
            <section className={`${panel} space-y-3`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-semibold">{t("paper.result")}</h2>
                {shown.data_provenance && (
                  <p className="font-mono text-xs text-muted-foreground">
                    {shown.data_provenance.source} ·{" "}
                    {shown.data_provenance.bars_as_of}
                  </p>
                )}
              </div>
              {shown.code && (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 font-mono text-sm text-destructive"
                >
                  {shown.code}: {shown.message}
                </p>
              )}
              {!!shown.fills?.length && (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border/60">
                        {ORDER_LABELS.map((key) => (
                          <th
                            key={key}
                            className="px-2 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground"
                          >
                            {t(`paper.${key}`)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shown.fills.map((f, i) => (
                        <tr
                          key={i}
                          className="border-t border-border/40 transition-colors duration-150 ease-out hover:bg-muted/40"
                        >
                          <td className="px-2 py-2 tabular-nums">
                            {f.trade_date}
                          </td>
                          <td className="px-2 py-2 font-mono">{f.symbol}</td>
                          <td className="px-2 py-2">
                            {t(f.side === "buy" ? "paper.buy" : "paper.sell")}
                          </td>
                          <td className="px-2 py-2 tabular-nums">
                            {number(f.qty)}
                          </td>
                          <td className="px-2 py-2 tabular-nums">
                            {number(f.price)}
                          </td>
                          <td className="px-2 py-2 tabular-nums">
                            {number(f.fee)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {!!shown.rejected_orders?.length && (
                <ul className="space-y-1">
                  {shown.rejected_orders.map((r, i) => (
                    <li
                      key={i}
                      className="flex items-center gap-2 text-sm text-destructive"
                    >
                      <span className="font-mono">{r.symbol}</span>
                      <span className="text-xs">{r.reason_code}</span>
                    </li>
                  ))}
                </ul>
              )}
              {!!shown.warnings?.length && (
                <ul className="space-y-1">
                  {shown.warnings.map((w, i) => (
                    <li key={i} className="text-xs text-muted-foreground">
                      {w}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {!!history.length && (
            <section className={`${panel} space-y-3`}>
              <h2 className="text-base font-semibold">
                {t("paper.history")}{" "}
                <span className="font-normal text-muted-foreground">
                  ({currency})
                </span>
              </h2>
              <div className="max-h-64 overflow-auto rounded-lg border border-border/60">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-card">
                    <tr className="border-b border-border/60">
                      <th className="px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {t("paper.date")}
                      </th>
                      <th className="px-3 py-2 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {t("paper.nav")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {history
                      .flatMap((h) => h.nav_series ?? [])
                      .map((n) => (
                        <tr
                          key={n.date}
                          className="border-t border-border/40 transition-colors duration-150 ease-out hover:bg-muted/40"
                        >
                          <td className="px-3 py-2 tabular-nums">{n.date}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {number(n.nav)}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
