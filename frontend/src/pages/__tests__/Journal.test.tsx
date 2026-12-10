import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Journal } from "../Journal";

const demoRows = [
  { id: "a", account_id: "default", symbol: "AAPL", side: "buy", quantity: 10, price: 100, fee: 1, executed_at: "2026-01-05T14:30:00Z", asset_class: null, source: "manual", note: null, created_at: "2026-01-05T14:30:00Z" },
  { id: "b", account_id: "default", symbol: "AAPL", side: "sell", quantity: 10, price: 110, fee: 1, executed_at: "2026-01-07T15:00:00Z", asset_class: null, source: "manual", note: null, created_at: "2026-01-07T15:00:00Z" },
];

// The server owns pairing: (110 - 100) * 10 - 2 fees = 98.
const summary = {
  executions: 2,
  closedTrades: 1,
  currencies: {
    USD: {
      closedTrades: 1,
      netPnl: 98,
      expectancy: 98,
      wins: 1,
      losses: 0,
      breakevens: 0,
      winRate: 1,
      profitFactorIsInfinite: false,
      profitFactor: null,
      avgWin: 98,
      avgLoss: null,
      largestWin: 98,
      largestLoss: null,
      avgHoldDays: 2.02,
      maxDrawdown: 0,
    },
  },
  equity: [{ t: "2026-01-07T15:00:00Z", cumNetPnl: 98 }],
  openPositions: [],
  roundTrips: [{
    symbol: "AAPL",
    side: "long",
    qty: 10,
    buyPrice: 100,
    sellPrice: 110,
    buyAt: "2026-01-05T14:30:00Z",
    sellAt: "2026-01-07T15:00:00Z",
    holdDays: 2.02,
    pnl: 98,
    pnlPct: 0.098,
    currency: "USD",
  }],
};

vi.mock("@/lib/journalApi", () => ({
  listJournalExecutions: vi.fn(async () => demoRows),
  listJournalEntries: vi.fn(async () => [{ date: "2026-01-05", body: "Chased momentum.", updatedAt: "x" }]),
  getJournalSummary: vi.fn(async () => summary),
  addJournalExecutions: vi.fn(async () => ({ added: 0 })),
  deleteJournalExecution: vi.fn(async () => ({ deleted: "" })),
  clearJournalExecutions: vi.fn(async () => ({ deleted: 0 })),
  saveJournalEntry: vi.fn(async () => ({ date: "", body: "", updatedAt: "" })),
  deleteJournalEntry: vi.fn(async () => ({ deleted: "" })),
}));

beforeEach(() => vi.clearAllMocks());

describe("journal page", () => {
  it("renders the server's round trips and metrics", async () => {
    const { container } = render(<MemoryRouter><Journal /></MemoryRouter>);
    // The net P&L card and the round-trip row show the same paired result.
    expect((await screen.findAllByText("$98.00")).length).toBeGreaterThan(0);
    expect(container.querySelectorAll("table").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Round trips")).toBeInTheDocument();
    expect(screen.getByText("Executions")).toBeInTheDocument();
    expect(screen.getByText("Chased momentum.")).toBeInTheDocument();
  });
});
