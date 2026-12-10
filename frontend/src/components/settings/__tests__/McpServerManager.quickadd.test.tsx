import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { McpServerManager } from "../McpServerManager";
import type { ExtensionsResponse } from "@/lib/extensionsApi";

const apiMock = vi.hoisted(() => ({
  resolveMcpSource: vi.fn(),
  testMcpServer: vi.fn(),
  upsertMcpServer: vi.fn(),
  deleteMcpServer: vi.fn(),
}));

vi.mock("@/lib/api", () => ({ api: apiMock }));
vi.mock("@/lib/extensionsApi", () => ({
  upsertMcpServer: (name: string, payload: unknown) => apiMock.upsertMcpServer(name, payload),
  deleteMcpServer: (name: string) => apiMock.deleteMcpServer(name),
}));

const DATA: ExtensionsResponse = {
  config_path: "~/.omega-ai/config.json",
  writable: true,
  config_error: null,
  mcp_servers: [],
  skills: [],
  skills_directory: "~/.omega-ai/skills",
  plugins: [],
  plugin_errors: [],
  plugin_directory: "~/.omega-ai/plugins",
  mcp_plugin: {
    command: "vibe-trading-mcp",
    transport: "stdio",
    config: { mcpServers: { "vibe-trading": { command: "vibe-trading-mcp" } } },
  },
};

const DRAFT = {
  name: "luxalgo",
  transport: "streamableHttp" as const,
  command: "",
  args: [],
  url: "https://mcp.luxalgo.com/mcp",
  env_keys: [],
  header_keys: [],
  tool_timeout: 30,
  notes: ["The project publishes a hosted endpoint, so nothing has to be installed."],
  source_kind: "github" as const,
  source: "https://github.com/LuxAlgo/luxalgo-mcp-server.git",
  repo_url: "https://github.com/LuxAlgo/luxalgo-mcp-server",
  alternatives: [
    {
      name: "luxalgo-mcp",
      transport: "stdio" as const,
      command: "npx",
      args: ["-y", "@luxalgo/mcp"],
      url: "",
      env_keys: [],
      header_keys: [],
      tool_timeout: 30,
      notes: ["Runs the published npm package; Node.js must be installed."],
      source_kind: "github" as const,
      source: "https://github.com/LuxAlgo/luxalgo-mcp-server.git",
      repo_url: "https://github.com/LuxAlgo/luxalgo-mcp-server",
    },
  ],
};

describe("McpServerManager quick add", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    apiMock.resolveMcpSource.mockResolvedValue(DRAFT);
    apiMock.testMcpServer.mockResolvedValue({
      ok: true,
      tools: [{ name: "library_search", description: "Search the library" }],
      tool_count: 75,
      error: "",
      elapsed_ms: 3299,
    });
  });

  it("resolves a pasted repository into a draft and offers the alternatives", async () => {
    render(<McpServerManager data={DATA} onUpdate={() => {}} />);

    fireEvent.change(screen.getByRole("textbox", { name: "MCP server link, command, or JSON" }), {
      target: { value: "https://github.com/LuxAlgo/luxalgo-mcp-server.git" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find server" }));

    expect(await screen.findByText("luxalgo")).toBeInTheDocument();
    expect(screen.getByText("https://mcp.luxalgo.com/mcp")).toBeInTheDocument();
    expect(screen.getByText(/hosted endpoint/)).toBeInTheDocument();
    // the npm alternative is a tab, not the selected draft
    expect(screen.getByRole("button", { name: "npx" })).toBeInTheDocument();
    expect(apiMock.resolveMcpSource).toHaveBeenCalledWith("https://github.com/LuxAlgo/luxalgo-mcp-server.git");
  });

  it("tests a draft and fills the form with it", async () => {
    render(<McpServerManager data={DATA} onUpdate={() => {}} />);

    fireEvent.change(screen.getByRole("textbox", { name: "MCP server link, command, or JSON" }), {
      target: { value: "LuxAlgo" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find server" }));
    await screen.findByText("luxalgo");

    fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
    expect(await screen.findByText(/Connected — 75 tools/)).toBeInTheDocument();
    expect(apiMock.testMcpServer).toHaveBeenCalledWith(
      expect.objectContaining({ transport: "streamableHttp", url: "https://mcp.luxalgo.com/mcp" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Fill the form" }));
    const name = await screen.findByRole("textbox", { name: "Server name" });
    expect(name).toHaveValue("luxalgo");
    expect(screen.getByRole("textbox", { name: "Endpoint URL" })).toHaveValue("https://mcp.luxalgo.com/mcp");
  });

  it("reports a resolution failure inline", async () => {
    apiMock.resolveMcpSource.mockRejectedValue(new Error("That does not look like a GitHub link."));
    render(<McpServerManager data={DATA} onUpdate={() => {}} />);

    fireEvent.change(screen.getByRole("textbox", { name: "MCP server link, command, or JSON" }), {
      target: { value: "hello world" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find server" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That does not look like a GitHub link.");
  });

  it("never enables a test or save when the config is read-only", async () => {
    render(<McpServerManager data={{ ...DATA, writable: false }} onUpdate={() => {}} />);

    fireEvent.change(screen.getByRole("textbox", { name: "MCP server link, command, or JSON" }), {
      target: { value: "LuxAlgo" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Find server" }));
    await screen.findByText("luxalgo");

    expect(screen.getByRole("button", { name: "Test connection" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Fill the form" })).toBeDisabled();
  });
});
