import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import i18n from "@/i18n";
import { SidebarNavigation } from "../SidebarNavigation";
import { PageHelp } from "../PageHelp";

beforeAll(async () => { await i18n.changeLanguage("en"); });
beforeEach(() => { window.localStorage.clear(); });

function renderNavigation(path = "/", collapsed = false) {
  return render(<MemoryRouter initialEntries={[path]}><SidebarNavigation collapsed={collapsed} /><PageHelp /></MemoryRouter>);
}

it("renders the requested workspace, analysis, operations and More routes without changing URLs", () => {
  renderNavigation("/agent/chat");
  expect(within(screen.getByRole("region", { name: "Workspace" })).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual(["/agent/chat", "/reports", "/research-artifacts", "/paper-trading", "/portfolio", "/journal"]);
  expect(within(screen.getByRole("region", { name: "Analysis" })).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual(["/alpha-zoo", "/research-lab", "/agent/charts", "/options", "/correlation"]);
  expect(within(screen.getByRole("region", { name: "Operations" })).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual(["/scheduled", "/runtime"]);
  expect(screen.getByRole("link", { name: "Chat" })).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
});

it("collapses Analysis and Operations, keeps More closed by default, and persists disclosures", () => {
  window.localStorage.clear();
  renderNavigation("/agent/chat");
  expect(screen.getByRole("region", { name: "Analysis" })).toBeVisible();
  expect(screen.getByRole("region", { name: "Operations" })).toBeVisible();
  expect(screen.getByRole("region", { name: "More" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Pixel Office" })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "More" }));
  expect(screen.getByRole("link", { name: "Pixel Office" })).toBeVisible();
  expect(window.localStorage.getItem("qa-nav-more")).toBe("open");

  fireEvent.click(screen.getByRole("button", { name: "Analysis" }));
  expect(screen.getByRole("region", { name: "Analysis" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Factors" })).not.toBeInTheDocument();
  expect(window.localStorage.getItem("qa-nav-analysis")).toBe("closed");
});

it("retains labels and help in a compact sidebar, including nested factor routes", () => {
  renderNavigation("/alpha-zoo/compare", true);
  const link = screen.getByRole("link", { name: "Factors" });
  expect(link).toHaveAttribute("aria-current", "page");
  expect(link).toHaveAttribute("title", expect.stringContaining("stock-selection signals"));
  expect(screen.getByRole("navigation").querySelectorAll('[aria-current="page"]')).toHaveLength(1);
});

it("explains the backtest prerequisite and the separate location of chat-generated documents", () => {
  renderNavigation("/reports");
  fireEvent.click(screen.getByText("How to use Backtests"));
  expect(screen.getByText(/Download PDFs and other chat-generated documents/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Start with the research assistant" })).toHaveAttribute("href", "/agent/chat");
});

it("resets page help on navigation and states the scheduler prerequisite", () => {
  renderNavigation("/reports");
  fireEvent.click(screen.getByText("How to use Backtests"));
  fireEvent.click(screen.getByRole("link", { name: "Schedules" }));
  const summary = screen.getByText("How to use Schedules");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(screen.getByText(/local scheduler must be enabled/)).toBeVisible();
});

it("opens a labeled feature menu in compact mode and returns focus on Escape", () => {
  renderNavigation("/", true);
  const trigger = screen.getByRole("button", { name: "Browse features" });
  fireEvent.click(trigger);
  const menu = screen.getByRole("navigation", { name: "Browse features" });
  fireEvent.click(within(menu).getByRole("button", { name: "More" }));
  expect(within(menu).getByText("Options")).toBeVisible();
  expect(within(menu).getByText("Pixel Office")).toBeVisible();
  expect(within(menu).getByText("Live status")).toBeVisible();
  expect(within(menu).getAllByRole("link")).toHaveLength(14);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("navigation", { name: "Browse features" })).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("closes the feature menu after selecting a destination", () => {
  renderNavigation("/", true);
  fireEvent.click(screen.getByRole("button", { name: "Browse features" }));
  const menu = screen.getByRole("navigation", { name: "Browse features" });
  fireEvent.click(within(menu).getByRole("link", { name: "Backtests" }));
  expect(screen.queryByRole("navigation", { name: "Browse features" })).not.toBeInTheDocument();
  expect(screen.getByText("How to use Backtests")).toBeInTheDocument();
});


it("links paper accounts and explains completed-session simulation", () => {
  renderNavigation("/paper-trading");
  expect(screen.getByRole("link", { name: "Paper trading" })).toHaveAttribute("aria-current", "page");
  fireEvent.click(screen.getByText("How to use Paper trading"));
  expect(screen.getByText(/No broker orders are sent/)).toBeVisible();
  expect(screen.getByText(/Only completed daily bars can settle/)).toBeVisible();
});
