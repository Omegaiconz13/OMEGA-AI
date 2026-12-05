import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSession: vi.fn(),
  sendMessage: vi.fn(),
  sseUrl: vi.fn(() => "http://127.0.0.1:8899/sessions/s1/events"),
  connect: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: {
    createSession: (...args: unknown[]) => mocks.createSession(...args),
    sendMessage: (...args: unknown[]) => mocks.sendMessage(...args),
    sseUrl: (...args: unknown[]) => mocks.sseUrl(...args),
  },
}));

vi.mock("@/hooks/useSSE", () => ({
  useSSE: () => ({ connect: mocks.connect, disconnect: mocks.disconnect }),
}));

vi.mock("@/components/chat/EnhancedMarkdown", () => ({
  default: ({ content }: { content: string }) => <p>{content}</p>,
}));

vi.mock("@/components/chat/ModelEffortControls", () => ({
  ModelEffortControls: () => <div data-testid="model-controls" />,
}));

import { NinethChat } from "../NinethChat";

beforeEach(() => {
  mocks.createSession.mockReset().mockResolvedValue({ session_id: "s1" });
  mocks.sendMessage.mockReset().mockResolvedValue({ message_id: "m1", attempt_id: "a1" });
  mocks.connect.mockReset();
  mocks.disconnect.mockReset();
});

function renderChat() {
  return render(
    <MemoryRouter>
      <NinethChat />
    </MemoryRouter>,
  );
}

describe("NinethChat", () => {
  it("opens with the empty state and its suggestions", () => {
    renderChat();
    expect(screen.getByText("Ready when you are")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /backtest/i }).length).toBeGreaterThan(0);
  });

  it("sends through a real session and streams the reply", async () => {
    renderChat();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Backtest a breakout" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => expect(mocks.createSession).toHaveBeenCalled());
    await waitFor(() => expect(mocks.sendMessage).toHaveBeenCalledWith("s1", "Backtest a breakout"));
    expect(mocks.connect).toHaveBeenCalledWith("http://127.0.0.1:8899/sessions/s1/events", expect.anything());
    expect(screen.getByText("Backtest a breakout")).toBeInTheDocument();
  });

  it("replays the SSE feed into the transcript as it arrives", async () => {
    renderChat();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mocks.connect).toHaveBeenCalled());

    const handlers = mocks.connect.mock.calls.at(-1)![1] as Record<string, (d: unknown) => void>;
    handlers.text_delta({ delta: "The " });
    handlers.text_delta({ delta: "20d breakout passes." });
    handlers.done({});
    await waitFor(() => expect(screen.getByText(/20d breakout passes/)).toBeInTheDocument());
    expect(screen.queryByText(/Nineth is working/)).not.toBeInTheDocument();
  });

  it("surfaces tool activity as compact rows", async () => {
    renderChat();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "go" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mocks.connect).toHaveBeenCalled());

    const handlers = mocks.connect.mock.calls.at(-1)![1] as Record<string, (d: unknown) => void>;
    handlers.tool_call({ tool: "backtest_tool" });
    expect(await screen.findByText("backtest_tool")).toBeInTheDocument();
    handlers.tool_result({ tool: "backtest_tool", status: "ok" });
  });
});
