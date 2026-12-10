import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VelaWorkspace, WorkspaceState } from "@luxalgo/vela/workspace";

const panel = vi.hoisted(() => ({ mount: null as any, unregistered: null as string | null }));

vi.mock("@luxalgo/vela-ui/icons", () => ({ registerIcon: vi.fn() }));
vi.mock("@luxalgo/vela/plugin", () => ({
  registerSidePanel: vi.fn((descriptor: { mount: any }) => {
    panel.mount = descriptor.mount;
  }),
  unregisterSidePanel: vi.fn((id: string) => {
    panel.unregistered = id;
  }),
}));

import {
  TEMPLATE_STORAGE_KEY,
  applyTemplate,
  captureTemplate,
  deleteTemplate,
  ensureTemplatesPanel,
  exportTemplatesDocument,
  importTemplatesDocument,
  mergeTemplates,
  readTemplates,
  removeTemplatesPanel,
  saveTemplate,
  setTemplatesWorkspace,
  writeTemplates,
  type ChartTemplate,
} from "../VelaTemplatesPanel";

function state(): WorkspaceState {
  return {
    version: 1,
    layout: "2h",
    activeCellId: "c2",
    charts: [
      {
        id: "c1",
        symbol: "AAPL",
        timeframe: "1D",
        priceStyle: "line",
        indicators: { manifest: ["EMA 20"], natives: [] },
        rendererConfig: { candles: { upColor: "#0f0" } },
        drawings: { version: 1, drawings: [{ id: "d1" }] },
      },
      {
        id: "c2",
        symbol: "BTCUSDT",
        timeframe: "5",
        priceStyle: "candles",
        indicators: { manifest: ["RSI"], natives: ["volume"] },
        rendererConfig: { candles: { upColor: "#00f" } },
        drawings: { version: 1, drawings: [{ id: "d2" }, { id: "d3" }] },
      },
    ],
  };
}

function fakeWs(doc: WorkspaceState, chart?: { config: unknown; drawings: unknown }) {
  const applied: WorkspaceState[] = [];
  const ws = {
    getState: () => structuredClone(doc),
    applyState: vi.fn((next: WorkspaceState) => applied.push(next)),
    active: chart
      ? {
          chart: {
            renderer: { getConfig: () => chart.config },
            drawings: { toJSON: () => chart.drawings },
          },
        }
      : undefined,
  } as unknown as VelaWorkspace;
  return { ws, applied };
}

beforeEach(() => {
  localStorage.clear();
  panel.mount = null;
  panel.unregistered = null;
  setTemplatesWorkspace(null);
});

afterEach(() => {
  removeTemplatesPanel();
  document.body.textContent = "";
});

describe("chart templates", () => {
  it("captures the active chart's setup without its market", () => {
    const { ws } = fakeWs(state(), { config: { live: { upColor: "#0f0" } }, drawings: { version: 1, drawings: [] } });
    const template = captureTemplate("  Momentum  ", ws)!;
    expect(template.name).toBe("Momentum");
    expect(template.priceStyle).toBe("candles");
    expect(template.indicators).toEqual({ manifest: ["RSI"], natives: ["volume"] });
    expect(template.rendererConfig).toEqual({ live: { upColor: "#0f0" } });
    expect(template.drawings).toEqual({ version: 1, drawings: [] });
    // A template is market-agnostic.
    expect(template).not.toHaveProperty("symbol");
    expect(template).not.toHaveProperty("timeframe");
  });

  it("applies to the active cell only unless asked for every chart", () => {
    const doc = state();
    const { ws, applied } = fakeWs(doc);
    const template: ChartTemplate = {
      id: "t1",
      name: "Quiet",
      savedAt: new Date().toISOString(),
      priceStyle: "area",
      rendererConfig: { canvas: { background: "#000" } },
      drawings: { version: 1, drawings: [] },
      indicators: { manifest: ["EMA 20"], natives: [] },
    };

    expect(applyTemplate(template, ws)).toBe(1);
    expect(applied.at(-1)!.charts[1]).toMatchObject({
      symbol: "BTCUSDT",
      timeframe: "5",
      priceStyle: "area",
      rendererConfig: { canvas: { background: "#000" } },
      indicators: { manifest: ["EMA 20"], natives: [] },
    });
    // The other cell is untouched.
    expect(applied.at(-1)!.charts[0].priceStyle).toBe("line");

    expect(applyTemplate(template, ws, { all: true })).toBe(2);
    expect(applied.at(-1)!.charts[0].priceStyle).toBe("area");
  });

  it("replaces the drawing and indicator sets, so an empty template clears them", () => {
    const { ws, applied } = fakeWs(state());
    const empty: ChartTemplate = {
      id: "t2",
      name: "Bare",
      savedAt: new Date().toISOString(),
      drawings: { version: 1, drawings: [] },
      indicators: { manifest: [], natives: [] },
    };
    applyTemplate(empty, ws);
    expect(applied.at(-1)!.charts[1].drawings).toEqual({ version: 1, drawings: [] });
    expect(applied.at(-1)!.charts[1].indicators).toEqual({ manifest: [], natives: [] });
  });

  it("saves, overwrites by name, deletes and persists", () => {
    const first = captureTemplate("Scalps", fakeWs(state()).ws)!;
    saveTemplate(first);
    expect(readTemplates().map((t) => t.name)).toEqual(["Scalps"]);

    const replacement = { ...first, id: "new", savedAt: new Date().toISOString() };
    saveTemplate(replacement);
    const list = readTemplates();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe("new");

    deleteTemplate("new");
    expect(readTemplates()).toEqual([]);
    expect(localStorage.getItem(TEMPLATE_STORAGE_KEY)).toBeTruthy();
  });

  it("round-trips through the export document and drops nameless rows", () => {
    saveTemplate({
      id: "t1",
      name: "Grid",
      savedAt: "2026-01-01T00:00:00.000Z",
      rendererConfig: { grid: false },
    });
    const raw = exportTemplatesDocument();
    const imported = importTemplatesDocument(raw);
    expect(imported).toHaveLength(1);
    expect(imported[0]).toMatchObject({ name: "Grid", rendererConfig: { grid: false } });

    expect(importTemplatesDocument(JSON.stringify({ templates: [{ name: "  " }] }))).toEqual([]);
    expect(importTemplatesDocument("not json")).toEqual([]);
    localStorage.setItem(TEMPLATE_STORAGE_KEY, "{broken");
    expect(readTemplates()).toEqual([]);
    expect(writeTemplates(imported)).toBe(true);
  });

  it("merges imported templates over same-name entries", () => {
    saveTemplate({ id: "a", name: "One", savedAt: "2026-01-01T00:00:00.000Z" });
    saveTemplate({ id: "b", name: "Two", savedAt: "2026-01-02T00:00:00.000Z" });
    const merged = mergeTemplates([
      { id: "c", name: "Two", savedAt: "2026-02-01T00:00:00.000Z", priceStyle: "line" },
      { id: "d", name: "Three", savedAt: "2026-02-02T00:00:00.000Z" },
    ]);
    expect(merged.map((t) => t.name).sort()).toEqual(["One", "Three", "Two"]);
    expect(merged.find((t) => t.name === "Two")!.id).toBe("c");
  });

  it("renders saved templates and the empty state", () => {
    ensureTemplatesPanel();
    setTemplatesWorkspace(fakeWs(state()).ws);
    const host = document.createElement("div");
    panel.mount({}, host, { slot: document.createElement("div"), setTitle: vi.fn(), maximized: false, setMaximized: vi.fn(), close: vi.fn() });
    expect(host.textContent).toContain("No templates yet");

    saveTemplate(captureTemplate("Grid look", fakeWs(state()).ws)!);
    const row = host.querySelector<HTMLElement>('[data-template-row="Grid look"]');
    expect(row).not.toBeNull();
    expect(row!.textContent).toContain("2 indicators");
    expect(row!.textContent).toContain("2 drawings");

    const apply = [...row!.querySelectorAll("button")].find((b) => b.textContent === "Apply")!;
    apply.click();
    expect(host.querySelector("[data-template-status]")!.textContent).toContain("Applied");
  });
});
