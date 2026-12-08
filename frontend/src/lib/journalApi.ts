import { request } from "@/lib/api";

/** A stored fill — the journal's atomic fact. Mirrors the backend row. */
export interface JournalExecution {
  id: string;
  account_id: string;
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  executed_at: string;
  asset_class: string | null;
  source: string;
  note: string | null;
  created_at: string;
}

/** Input shape for adding fills (camelCase like the other POST bodies). */
export interface JournalExecutionInput {
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  executedAt: string;
  assetClass?: string | null;
  source?: string;
  note?: string | null;
}

export interface JournalEntry {
  date: string;
  body: string;
  updatedAt: string;
}

/**
 * A closed round trip as the server paired it. The backend owns pairing and
 * P&L semantics; the page only formats what this payload contains.
 */
export interface JournalRoundTrip {
  symbol: string;
  side: "long" | "short";
  qty: number;
  buyPrice: number;
  sellPrice: number;
  buyAt: string;
  sellAt: string;
  holdDays: number;
  pnl: number;
  /** P&L as a fraction of entry notional (0.098 = 9.8%). */
  pnlPct: number;
  currency: string | null;
}

/** Aggregate stats for one settlement currency; never summed across currencies. */
export interface JournalCurrencySummary {
  closedTrades: number;
  netPnl: number;
  expectancy: number | null;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number | null;
  profitFactorIsInfinite: boolean;
  profitFactor: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  largestWin: number | null;
  largestLoss: number | null;
  avgHoldDays: number | null;
  maxDrawdown: number;
}

export interface JournalSummary {
  executions: number;
  closedTrades: number;
  currencies: Record<string, JournalCurrencySummary>;
  equity: { t: string; cumNetPnl: number }[];
  openPositions: { symbol: string; netQuantity: number }[];
  roundTrips: JournalRoundTrip[];
}

export const listJournalExecutions = (symbol?: string, limit = 5000): Promise<JournalExecution[]> =>
  request(`/journal/executions?limit=${limit}${symbol ? `&symbol=${encodeURIComponent(symbol)}` : ""}`);

export const addJournalExecutions = (items: JournalExecutionInput[]): Promise<{ added: number }> =>
  request("/journal/executions", { method: "POST", body: JSON.stringify({ items }) });

export const deleteJournalExecution = (id: string): Promise<{ deleted: string }> =>
  request(`/journal/executions/${encodeURIComponent(id)}`, { method: "DELETE" });

export const clearJournalExecutions = (): Promise<{ deleted: number }> =>
  request("/journal/executions", { method: "DELETE" });

export const listJournalEntries = (): Promise<JournalEntry[]> => request("/journal/entries");

/**
 * Paired round trips, per-currency metrics and the equity curve, computed once
 * on the server. The agent tool reads the same summary, so the page and the
 * agent can never disagree about a trade's P&L.
 */
export const getJournalSummary = (): Promise<JournalSummary> =>
  request("/journal/summary");

export const saveJournalEntry = (date: string, body: string): Promise<JournalEntry> =>
  request("/journal/entries", { method: "POST", body: JSON.stringify({ date, body }) });

export const deleteJournalEntry = (date: string): Promise<{ deleted: string }> =>
  request(`/journal/entries/${date}`, { method: "DELETE" });
