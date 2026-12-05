import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { Home } from "../Home";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/about"]}>
      <Home />
    </MemoryRouter>,
  );
}

// The landing page renders every section at once, so give it room on a busy machine.
describe("landing page", () => {
  it("links every section from the top navigation", () => {
    renderPage();
    // The desktop bar and the mobile menu both carry the label; the first is the bar.
    const nav = screen.getAllByRole("navigation", { name: "Site navigation" })[0];
    const hrefs = within(nav)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(["#features", "#how-it-works", "#audience", "#access", "#faq"]);
  });

  it("shows who the desk is built for", () => {
    const { container } = renderPage();
    const section = container.querySelector("#audience");
    expect(section).not.toBeNull();
    expect(within(section as HTMLElement).getByText("Who it's for")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("The swing trader")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("The quant developer")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("The research desk")).toBeInTheDocument();
  });

  it("explains how the desk is licensed, keyed and kept honest", () => {
    const { container } = renderPage();
    const section = container.querySelector("#access");
    expect(section).not.toBeNull();
    const access = within(section as HTMLElement);
    expect(access.getByText("Open source")).toBeInTheDocument();
    expect(access.getByText("Bring your own keys")).toBeInTheDocument();
    expect(access.getByText("Paper before live")).toBeInTheDocument();
  });

  it("offers the live market chart without loading it", () => {
    const { container } = renderPage();
    const section = container.querySelector("#market");
    expect(section).not.toBeNull();
    const market = within(section as HTMLElement);
    expect(market.getByRole("heading", { name: "Start from the market, not the model" })).toBeInTheDocument();
    expect(market.getByRole("link", { name: "Open the chart workspace" })).toHaveAttribute("href", "/agent/charts");
    expect(section?.querySelector('script[src*="tradingview"]')).toBeNull();
  });

  it("keeps the calls to action inside the app", () => {
    renderPage();
    // "Agent" is the primary CTA label; "Ask the agent" (FAQ) is lowercase and does not match.
    const agent = screen.getAllByRole("link", { name: /^Agent/ });
    expect(agent.length).toBeGreaterThan(0);
    for (const link of agent) {
      expect(link).toHaveAttribute("href", "/agent/chat");
    }
    for (const link of screen.getAllByRole("link", { name: /Browse charts/ })) {
      expect(link).toHaveAttribute("href", "/agent/charts");
    }
  });
}, 20_000);
