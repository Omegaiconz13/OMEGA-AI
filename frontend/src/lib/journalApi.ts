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

export const listJournalExecutions = (symbol?: string, limit = 5000): Promise<JournalExecution[]> =>
  request(`/journal/executions?limit=${limit}${symbol ? `&symbol=${encodeURIComponent(symbol)}` : ""}`);

export const addJournalExecutions = (items: JournalExecutionInput[]): Promise<{ added: number }> =>
  request("/journal/executions", { method: "POST", body: JSON.stringify({ items }) });

export const deleteJournalExecution = (id: string): Promise<{ deleted: string }> =>
  request(`/journal/executions/${encodeURIComponent(id)}`, { method: "DELETE" });

export const clearJournalExecutions = (): Promise<{ deleted: number }> =>
  request("/journal/executions", { method: "DELETE" });

export const listJournalEntries = (): Promise<JournalEntry[]> => request("/journal/entries");

export const saveJournalEntry = (date: string, body: string): Promise<JournalEntry> =>
  request("/journal/entries", { method: "POST", body: JSON.stringify({ date, body }) });

export const deleteJournalEntry = (date: string): Promise<{ deleted: string }> =>
  request(`/journal/entries/${date}`, { method: "DELETE" });
