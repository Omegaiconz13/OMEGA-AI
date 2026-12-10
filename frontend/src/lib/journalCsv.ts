/**
 * Minimal statement-CSV bridge for the trade journal.
 *
 * Accepts a flat execution CSV — the same shape the page exports — with
 * case-insensitive headers: symbol; side (buy/sell); quantity (qty, shares,
 * size); price (fill price); fee (commission, fees — optional); executedAt
 * (datetime, time, date, executed_at — ISO 8601). The backend pairs the fills
 * into round trips; this module only parses and serialises the CSV bridge.
 */

import type { JournalExecutionInput } from "@/lib/journalApi";

const ALIASES: Record<string, string[]> = {
  symbol: ["symbol", "ticker", "instrument"],
  side: ["side", "action", "direction"],
  quantity: ["quantity", "qty", "shares", "size", "filled", "volume"],
  price: ["price", "fillprice", "fill price", "avgprice", "avg price"],
  fee: ["fee", "fees", "commission", "commissions"],
  executedAt: ["executedat", "executed at", "datetime", "date time", "time", "date", "timestamp"],
};

const HEADER_MAP = new Map<string, string>(
  Object.entries(ALIASES).flatMap(([canonical, names]) => names.map((n) => [n, canonical])),
);

const normalizeSide = (raw: string): "buy" | "sell" | null => {
  const v = raw.trim().toLowerCase();
  if (["buy", "b", "long", "purchase", "买入"].includes(v)) return "buy";
  if (["sell", "s", "short", "sale", "sold", "卖出"].includes(v)) return "sell";
  return null;
};

const toNumber = (raw: string): number | null => {
  const v = Number(raw.replace(/[",\s]/g, ""));
  return Number.isFinite(v) ? v : null;
};

const toIso = (raw: string): string | null => {
  const trimmed = raw.trim().replace(/^"|"$/g, "");
  const ms = Date.parse(trimmed.includes("T") || trimmed.includes(" ")
    ? trimmed
    : `${trimmed}T00:00:00Z`);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
};

export interface ParsedCsv {
  items: JournalExecutionInput[];
  skipped: number;
}

export function parseExecutionsCsv(text: string): ParsedCsv {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return { items: [], skipped: 0 };

  const header = splitCsvLine(lines[0]!).map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ""));
  const columns = header.map((h) => HEADER_MAP.get(h) ?? null);
  if (!columns.includes("symbol") || !columns.includes("side") || !columns.includes("executedAt")) {
    throw new Error("missing required columns");
  }
  const indexOf = (canonical: string) => columns.indexOf(canonical);

  const items: JournalExecutionInput[] = [];
  let skipped = 0;
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const symbol = (cells[indexOf("symbol")] ?? "").trim().replace(/^"|"$/g, "");
    const side = normalizeSide(cells[indexOf("side")] ?? "");
    const quantity = toNumber(cells[indexOf("quantity")] ?? "");
    const price = toNumber(cells[indexOf("price")] ?? "");
    const executedAt = toIso(cells[indexOf("executedAt")] ?? "");
    const feeCell = indexOf("fee") >= 0 ? toNumber(cells[indexOf("fee")] ?? "") : null;
    if (!symbol || !side || quantity === null || quantity <= 0 || price === null || price < 0 || !executedAt) {
      skipped += 1;
      continue;
    }
    items.push({
      symbol,
      side,
      quantity,
      price,
      fee: feeCell ?? 0,
      executedAt,
      source: "import",
    });
  }
  return { items, skipped };
}

/** Handles quoted fields with embedded commas; quotes are not unescaped beyond the trim. */
function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) {
      cells.push(current);
      current = "";
    } else current += ch;
  }
  cells.push(current);
  return cells;
}

export function executionsToCsv(
  rows: { symbol: string; side: string; quantity: number; price: number; fee: number; executed_at: string }[],
): string {
  const header = "symbol,side,quantity,price,fee,executedAt";
  const body = rows.map((r) =>
    [r.symbol, r.side, r.quantity, r.price, r.fee, r.executed_at].join(","),
  );
  return [header, ...body].join("\n");
}

/** Deterministic synthetic history so an empty journal can be explored. */
export function demoExecutions(): JournalExecutionInput[] {
  let seed = 0x5eed;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const symbols = ["AAPL", "MSFT", "NVDA", "SPY", "TSLA", "BTC-USD"];
  const basePrices: Record<string, number> = {
    AAPL: 228, MSFT: 425, NVDA: 132, SPY: 585, TSLA: 348, "BTC-USD": 96000,
  };
  const items: JournalExecutionInput[] = [];
  const start = Date.parse("2026-09-01T13:30:00Z");
  for (let i = 0; i < 42; i++) {
    const symbol = symbols[i % symbols.length]!;
    const dayOffset = Math.floor(i / symbols.length) * 2;
    const entryMs = start + dayOffset * 86400000 + Math.floor(rand() * 5) * 3600000;
    const holdDays = 1 + Math.floor(rand() * 4);
    const exitMs = entryMs + holdDays * 86400000;
    const direction = rand() > 0.42 ? "buy" : "sell";
    const move = (rand() - 0.42) * 0.06;
    const entry = basePrices[symbol]! * (1 + (rand() - 0.5) * 0.04);
    const exit = entry * (1 + (direction === "buy" ? move : -move));
    const qty = symbol === "BTC-USD" ? 0.1 + Math.floor(rand() * 4) / 100 : 10 + Math.floor(rand() * 40) * 5;
    items.push({
      symbol, side: direction as "buy" | "sell", quantity: qty,
      price: Number(entry.toFixed(2)), fee: 1.0,
      executedAt: new Date(entryMs).toISOString(), source: "manual",
    });
    items.push({
      symbol, side: direction === "buy" ? "sell" : "buy", quantity: qty,
      price: Number(exit.toFixed(2)), fee: 1.0,
      executedAt: new Date(exitMs).toISOString(), source: "manual",
    });
  }
  return items;
}
