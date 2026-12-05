import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Journal } from "../Journal";

const demoRows = [
  { id: "a", account_id: "default", symbol: "AAPL", side: "buy", quantity: 10, price: 100, fee: 1, executed_at: "2026-01-05T14:30:00Z", asset_class: null, source: "manual", note: null, created_at: "2026-01-05T14:30:00Z" },
  { id: "b", account_id: "default", symbol: "AAPL", side: "sell", quantity: 10, price: 110, fee: 1, executed_at: "2026-01-07T15:00:00Z", asset_class: null, source: "manual", note: null, created_at: "2026-01-07T15:00:00Z" },
];

vi.mock("@/lib/journalApi", () => ({
  listJournalExecutions: vi.fn(async () => demoRows),
  listJournalEntries: vi.fn(async () => [{ date: "2026-01-05", body: "Chased momentum.", updatedAt: "x" }]),
  addJournalExecutions: vi.fn(async () => ({ added: 0 })),
  deleteJournalExecution: vi.fn(async () => ({ deleted: "" })),
  clearJournalExecutions: vi.fn(async () => ({ deleted: 0 })),
  saveJournalEntry: vi.fn(async () => ({ date: "", body: "", updatedAt: "" })),
  deleteJournalEntry: vi.fn(async () => ({ deleted: "" })),
}));

beforeEach(() => vi.clearAllMocks());

describe("journal page", () => {
  it("pairs the stored fills into round trips and shows the metrics", async () => {
    const { container } = render(<MemoryRouter><Journal /></MemoryRouter>);
    // The one closed round trip: (110 - 100) * 10 - 2 fees = 98.
    expect((await screen.findAllByText("$98.00")).length).toBeGreaterThan(0);
    expect(container.querySelectorAll("table").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Round trips")).toBeInTheDocument();
    expect(screen.getByText("Executions")).toBeInTheDocument();
    expect(screen.getByText("Chased momentum.")).toBeInTheDocument();
  });
});
