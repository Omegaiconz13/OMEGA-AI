import { beforeEach, describe, expect, it, vi } from "vitest";

const plugin = vi.hoisted(() => ({
  registerIcon: vi.fn(),
  registerSidePanel: vi.fn(),
  unregisterSidePanel: vi.fn(),
  registerWidgetAction: vi.fn(),
}));

vi.mock("@luxalgo/vela-ui/icons", () => ({ registerIcon: plugin.registerIcon }));
vi.mock("@luxalgo/vela/plugin", () => plugin);
vi.mock("react-dom/client", () => ({
  createRoot: vi.fn(() => ({ render: vi.fn(), unmount: vi.fn() })),
}));

import { ensureNinethPanel, removeNinethPanel } from "../NinethPanel";
import { ensureReplayAction } from "../VelaReplayAction";

beforeEach(() => {
  for (const fn of Object.values(plugin)) fn.mockClear();
});

describe("Nineth side panel", () => {
  it("registers once with its own icon and a React chat body", () => {
    ensureNinethPanel();
    ensureNinethPanel();
    expect(plugin.registerSidePanel).toHaveBeenCalledTimes(2);
    const descriptors = plugin.registerSidePanel.mock.calls.map(([descriptor]) => descriptor);
    const descriptor = descriptors.find((entry) => entry.id === "vibe.nineth");
    const workbench = descriptors.find((entry) => entry.id === "vibe.workbench");
    expect(descriptor.icon).toBe("vibe-nineth");
    expect(descriptor.placement).toBe("column");
    expect(typeof descriptor.mount).toBe("function");
    expect(workbench.title).toBe("Pine Script");
    expect(workbench.icon).toBe("vibe-pine-script");
    expect(typeof workbench.mount).toBe("function");

    const body = document.createElement("div");
    const handle = descriptor.mount({}, body);
    expect(typeof handle.destroy).toBe("function");
    handle.destroy!();
  });

  it("unregisters on teardown", () => {
    ensureNinethPanel();
    removeNinethPanel();
    expect(plugin.unregisterSidePanel).toHaveBeenCalledWith("vibe.nineth");
  });
});

describe("Replay topbar action", () => {
  /** The module registers once per app load; capture the descriptor once. */
  let action: { run: (ctx: unknown) => void; id: string; target: string };

  it("registers a topbar toggle that starts replay ~100 bars back", () => {
    ensureReplayAction();
    expect(plugin.registerWidgetAction).toHaveBeenCalledTimes(1);
    action = plugin.registerWidgetAction.mock.calls[0][0];
    expect(action.id).toBe("vibe.replay.toggle");
    expect(action.target).toBe("topbar");
    expect(action.iconOnly).toBe(true);
    expect(action.align).toBe("right");

    const stop = vi.fn();
    const start = vi.fn();
    const toast = vi.fn();
    action.run({
      chart: { replay: { state: { active: false }, bounds: { first: 0, last: 200 * 60_000 }, start, stop } },
      timeframe: "1",
      toast,
    });
    expect(start).toHaveBeenCalledWith({ from: 100 * 60_000 });

    // Active replay is stopped by the same button.
    action.run({
      chart: { replay: { state: { active: true }, bounds: null, start, stop } },
      timeframe: "1",
      toast,
    });
    expect(stop).toHaveBeenCalled();
  });

  it("toasts instead of starting when nothing has loaded", () => {
    const toast = vi.fn();
    action.run({
      chart: { replay: { state: { active: false }, bounds: null, start: vi.fn(), stop: vi.fn() } },
      timeframe: "1D",
      toast,
    });
    expect(toast).toHaveBeenCalled();
  });
});
