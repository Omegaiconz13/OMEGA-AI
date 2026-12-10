import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WidgetContext } from "@luxalgo/vela";
import { ReplayWorkbench } from "../ReplayWorkbench";

const mocks = vi.hoisted(() => ({
  handlers: {} as Record<string, ((payload: unknown) => void)[]>,
  price: 100,
  start: vi.fn(),
  step: vi.fn(),
  play: vi.fn(),
  pause: vi.fn(),
  stop: vi.fn(),
  addIndicator: vi.fn(),
  toast: vi.fn(),
}));

const chart = {
  replay: {
    state: { active: false, playing: false },
    bounds: { first: 0, last: 200 * 3_600_000 },
    start: mocks.start,
    step: mocks.step,
    play: mocks.play,
    pause: mocks.pause,
    stop: mocks.stop,
  },
  indicators: () => [],
  on: (event: string, handler: (payload: unknown) => void) => {
    (mocks.handlers[event] ??= []).push(handler);
    return () => { mocks.handlers[event] = mocks.handlers[event].filter((entry) => entry !== handler); };
  },
  renderer: {
    onCrosshairMove: (handler: (event: { ohlc: { close: number } | null }) => void) => {
      (mocks.handlers.crosshair ??= []).push(handler as (payload: unknown) => void);
      return () => { mocks.handlers.crosshair = mocks.handlers.crosshair.filter((entry) => entry !== handler); };
    },
    dataWindowReadout: () => ({ ohlc: { c: String(mocks.price) } }),
  },
};

const context = {
  chart,
  timeframe: "60",
  addIndicator: mocks.addIndicator,
  toast: mocks.toast,
} as unknown as WidgetContext;

function emit(event: string, payload: unknown = {}) {
  for (const handler of mocks.handlers[event] ?? []) handler(payload);
}

beforeEach(() => {
  mocks.handlers = {};
  mocks.price = 100;
  for (const fn of [mocks.start, mocks.step, mocks.play, mocks.pause, mocks.stop, mocks.addIndicator, mocks.toast]) fn.mockReset();
});

describe("ReplayWorkbench", () => {
  it("updates manual-trade metrics from replay price changes", () => {
    render(<ReplayWorkbench context={context} />);
    expect(screen.getByText("+0")).toBeInTheDocument();
    mocks.price = 104;
    act(() => emit("replay:step"));
    expect(screen.getByText("+4")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("2.00R")).toBeInTheDocument();
  });

  it("filters the library and sends Pine examples to the editor", () => {
    render(<ReplayWorkbench context={context} />);
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search indicators" }), { target: { value: "rsi" } });
    // "rsi" now matches several shelf entries; the first result is the plain RSI study.
    fireEvent.click(screen.getAllByRole("button", { name: "Edit example" })[0]!);
    const editor = screen.getByRole("textbox", { name: "Pine Script editor" }) as HTMLTextAreaElement;
    expect(editor.value).toContain("ta.rsi");
    fireEvent.click(screen.getByRole("button", { name: "Run on chart" }));
    expect(mocks.addIndicator).toHaveBeenCalledWith(expect.objectContaining({
      name: "Custom Pine script",
      script: editor.value,
      id: "vibe-user-pine",
      language: "pine",
    }));
  });

  it("keeps replay metrics in the Pine panel without replay controls", () => {
    render(<ReplayWorkbench context={context} />);
    expect(screen.getByRole("button", { name: "Pine editor" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Library" })).toBeInTheDocument();
    expect(screen.getByText("Replay price")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start replay" })).not.toBeInTheDocument();
  });
});
