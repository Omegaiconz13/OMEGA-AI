import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import i18n from "@/i18n";
import { SidebarNavigation } from "../SidebarNavigation";
import { PageHelp } from "../PageHelp";

beforeAll(async () => { await i18n.changeLanguage("en"); });
beforeEach(() => { window.localStorage.clear(); });

function renderNavigation(path = "/agent/chat", collapsed = false) {
  return render(<MemoryRouter initialEntries={[path]}><SidebarNavigation collapsed={collapsed} /><PageHelp /></MemoryRouter>);
}

it("groups related features and reveals the secondary groups on demand", () => {
  renderNavigation();
  expect(within(screen.getByRole("region", { name: "Everyday research" })).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual(["/agent/chat", "/reports", "/research-artifacts"]);
  expect(within(screen.getByRole("region", { name: "Workspace" })).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual(["/paper-trading", "/portfolio", "/journal", "/pixel-office"]);
  expect(screen.queryByRole("region", { name: "Analysis" })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "More" }));
  expect(within(screen.getByRole("region", { name: "Analysis" })).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual(["/alpha-zoo", "/research-lab", "/agent/charts", "/options", "/correlation"]);
  expect(within(screen.getByRole("region", { name: "Operations" })).getAllByRole("link").map((link) => link.getAttribute("href")))
    .toEqual(["/scheduled", "/runtime"]);
  expect(screen.queryByRole("link", { name: "Settings" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Chat" })).toHaveAttribute("aria-current", "page");
});

it("opens the group containing the active route automatically", () => {
  renderNavigation("/options");
  const analysis = screen.getByRole("region", { name: "Analysis" });
  expect(within(analysis).getByRole("link", { name: "Options" })).toHaveAttribute("aria-current", "page");
  expect(within(analysis).getByRole("link", { name: "Options" })).toBeVisible();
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
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  fireEvent.click(screen.getByRole("link", { name: "Schedules" }));
  const summary = screen.getByText("How to use Schedules");
  expect(summary.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(screen.getByText(/local scheduler must be enabled/)).toBeVisible();
});

it("opens a labeled feature menu in compact mode and returns focus on Escape", () => {
  renderNavigation("/agent/chat", true);
  const trigger = screen.getByRole("button", { name: "Browse features" });
  fireEvent.click(trigger);
  const menu = screen.getByRole("navigation", { name: "Browse features" });
  expect(within(menu).getByText("Options")).toBeVisible();
  expect(within(menu).getByText("Charts")).toBeVisible();
  expect(within(menu).getByText("Paper trading")).toBeVisible();
  expect(within(menu).queryByText("Settings")).not.toBeInTheDocument();
  expect(within(menu).getAllByRole("link")).toHaveLength(14);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("navigation", { name: "Browse features" })).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("closes the feature menu after selecting a destination", () => {
  renderNavigation("/agent/chat", true);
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
