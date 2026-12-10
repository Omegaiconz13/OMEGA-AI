import { registerIcon } from "@luxalgo/vela-ui/icons";
import { registerSidePanel, unregisterSidePanel, type SidePanelHandle } from "@luxalgo/vela/plugin";
import type { VelaWorkspace, WorkspaceState, ChartState } from "@luxalgo/vela/workspace";

/**
 * Chart templates: a saved look for the chart that is NOT tied to the market.
 *
 * TradingView's template is the missing piece here: indicators, drawings and
 * the renderer's cosmetics (candle colors, grid, scale, animations) saved as
 * one named setup and re-applied to any symbol or cell. Vela already persists
 * the whole workspace document (`getState`/`applyState`); a template is one
 * chart's slice of that document with `symbol` and `timeframe` left out, so
 * applying it never switches the market.
 */
export interface ChartTemplate {
  id: string;
  name: string;
  savedAt: string;
  /** Renderer cosmetics document (`chart.renderer.getConfig()`). */
  rendererConfig?: unknown;
  /** User drawings document (`chart.drawings.toJSON()`). */
  drawings?: unknown;
  /** The indicator ledger (manifest names + native types with their inputs). */
  indicators?: ChartState["indicators"];
  /** The price style the setup was saved in (`candles`, `line`, …). */
  priceStyle?: string;
}

export const TEMPLATE_STORAGE_KEY = "omega.vela.templates.v1";
const PANEL_ID = "vibe.templates";
const ICON_ID = "vibe-templates";

const TEMPLATE_ICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"',
  ' fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">',
  '<path d="M4.25 2.25h5l2.5 2.5v9H4.25z"/>',
  '<path d="M9 2.25v2.75h2.75"/>',
  '<path d="M6 8.25h4M6 10.75h4"/>',
  "</svg>",
].join("");

let registered = false;
let workspaceRef: VelaWorkspace | null = null;
let mountedBodies = new Set<HTMLElement>();
/** Last feedback line, kept across re-renders (saving rebuilds the list). */
let lastStatus = "";

function setStatus(message: string): void {
  lastStatus = message;
  for (const body of mountedBodies) {
    const el = body.querySelector<HTMLElement>("[data-template-status]");
    if (el) el.textContent = message;
  }
}

/** The workspace whose active cell templates are captured from and applied to. */
export function setTemplatesWorkspace(ws: VelaWorkspace | null): void {
  workspaceRef = ws;
  refreshBodies();
}

/** Stored templates, newest first. Unreadable or malformed storage reads as empty. */
export function readTemplates(): ChartTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : (parsed as { templates?: unknown })?.templates;
    if (!Array.isArray(list)) return [];
    return list.map(sanitizeTemplate).filter((t): t is ChartTemplate => t !== null);
  } catch {
    return [];
  }
}

/** Persist the list; returns false when storage refuses (private mode, quota). */
export function writeTemplates(templates: ChartTemplate[]): boolean {
  try {
    localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify({ version: 1, templates }));
    return true;
  } catch {
    return false;
  }
}

function sanitizeTemplate(value: unknown): ChartTemplate | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = typeof row.name === "string" ? row.name.trim() : "";
  if (!name) return null;
  const indicators = row.indicators as ChartState["indicators"] | undefined;
  return {
    id: typeof row.id === "string" && row.id ? row.id : newId(),
    name: name.slice(0, 60),
    savedAt: typeof row.savedAt === "string" ? row.savedAt : new Date().toISOString(),
    ...(row.rendererConfig !== undefined ? { rendererConfig: row.rendererConfig } : {}),
    ...(row.drawings !== undefined ? { drawings: row.drawings } : {}),
    ...(indicators && typeof indicators === "object" ? { indicators } : {}),
    ...(typeof row.priceStyle === "string" ? { priceStyle: row.priceStyle } : {}),
  };
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** The chart document for the workspace's active cell (falls back to the first). */
export function activeChartState(state: WorkspaceState): ChartState | null {
  const charts = Array.isArray(state.charts) ? state.charts : [];
  return charts.find((chart) => chart.id === state.activeCellId) ?? charts[0] ?? null;
}

/**
 * Snapshot the active chart into a template. The market is deliberately left
 * out: a template carries the indicators, drawings and cosmetics only.
 */
export function captureTemplate(name: string, ws: VelaWorkspace | null): ChartTemplate | null {
  if (!ws) return null;
  const trimmed = name.trim().slice(0, 60);
  if (!trimmed) return null;
  const state = ws.getState();
  const cell = activeChartState(state);
  if (!cell) return null;
  const chart = ws.active?.chart;
  const rendererConfig = chart?.renderer.getConfig() ?? cell.rendererConfig;
  const drawings = chart?.drawings.toJSON() ?? cell.drawings;
  return {
    id: newId(),
    name: trimmed,
    savedAt: new Date().toISOString(),
    ...(cell.priceStyle !== undefined ? { priceStyle: cell.priceStyle } : {}),
    ...(rendererConfig !== undefined ? { rendererConfig } : {}),
    ...(drawings !== undefined ? { drawings } : {}),
    ...(cell.indicators !== undefined ? { indicators: cell.indicators } : {}),
  };
}

/**
 * Replace the target cells' look with the template's. Applying to one cell
 * keeps its symbol, timeframe and bar depth; `all` patches every cell so a
 * grid takes the same setup.
 */
export function applyTemplate(
  template: ChartTemplate,
  ws: VelaWorkspace | null,
  options: { all?: boolean } = {},
): number {
  if (!ws) return 0;
  const state = ws.getState();
  const active = activeChartState(state);
  const targets = options.all ? state.charts : active ? [active] : [];
  if (!targets.length) return 0;
  for (const cell of targets) {
    if (template.priceStyle !== undefined) cell.priceStyle = template.priceStyle;
    if (template.rendererConfig !== undefined) cell.rendererConfig = template.rendererConfig;
    // A template owns the drawing set too: applying an "empty" one clears.
    cell.drawings = template.drawings;
    cell.indicators = template.indicators ?? { manifest: [], natives: [] };
  }
  ws.applyState(state);
  return targets.length;
}

/** Upsert by name (saving "X" again replaces it) and persist. */
export function saveTemplate(template: ChartTemplate): ChartTemplate[] {
  const list = readTemplates().filter((row) => row.name !== template.name);
  const next = [template, ...list];
  writeTemplates(next);
  refreshBodies();
  return next;
}

export function deleteTemplate(id: string): ChartTemplate[] {
  const next = readTemplates().filter((row) => row.id !== id);
  writeTemplates(next);
  refreshBodies();
  return next;
}

/** Serialized document for the export button (or a file). */
export function exportTemplatesDocument(templates = readTemplates()): string {
  return JSON.stringify({ version: 1, templates }, null, 2);
}

/** Parse an exported document; unknown shapes read as no templates. */
export function importTemplatesDocument(raw: string): ChartTemplate[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : (parsed as { templates?: unknown })?.templates;
    if (!Array.isArray(list)) return [];
    return list.map(sanitizeTemplate).filter((t): t is ChartTemplate => t !== null);
  } catch {
    return [];
  }
}

/** Merge imported templates into storage, replacing same-name entries. */
export function mergeTemplates(incoming: ChartTemplate[]): ChartTemplate[] {
  const named = new Map(incoming.map((row) => [row.name, row] as const));
  for (const row of readTemplates()) {
    if (!named.has(row.name)) named.set(row.name, row);
  }
  const next = [...named.values()].slice(0, 100);
  writeTemplates(next);
  refreshBodies();
  return next;
}

function meta(template: ChartTemplate): string {
  const indicators = template.indicators
    ? (template.indicators.manifest?.length ?? 0) + (template.indicators.natives?.length ?? 0)
    : 0;
  const drawings = Array.isArray((template.drawings as { drawings?: unknown[] })?.drawings)
    ? ((template.drawings as { drawings: unknown[] }).drawings.length)
    : 0;
  const when = new Date(template.savedAt);
  const stamp = Number.isNaN(when.getTime())
    ? ""
    : when.toLocaleDateString(undefined, { day: "numeric", month: "short" }) +
      " " +
      when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  return [
    `${indicators} indicator${indicators === 1 ? "" : "s"}`,
    `${drawings} drawing${drawings === 1 ? "" : "s"}`,
    stamp,
  ].filter(Boolean).join(" · ");
}

function button(label: string, title: string, onClick: () => void, primary = false): HTMLButtonElement {
  const el = document.createElement("button");
  el.type = "button";
  el.textContent = label;
  el.title = title;
  el.setAttribute("aria-label", title);
  el.style.cssText =
    "border:1px solid currentColor;background:" +
    (primary ? "color-mix(in srgb, currentColor 16%, transparent)" : "transparent") + ";" +
    "font-weight:" + (primary ? "600" : "400") + ";" +
    "opacity:" + (primary ? "1" : ".75") + ";border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer";
  el.addEventListener("click", onClick);
  return el;
}

function renderBody(body: HTMLElement): void {
  body.textContent = "";
  mountedBodies.add(body);
  body.style.cssText = "display:flex;flex-direction:column;gap:8px;padding:10px;font-size:12px";

  const templates = readTemplates();
  const status = document.createElement("div");
  status.dataset.templateStatus = "";
  status.textContent = lastStatus;
  status.style.cssText = "min-height:16px;opacity:.65;font-size:11px";

  const saveRow = document.createElement("div");
  saveRow.style.cssText = "display:flex;gap:6px";
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.placeholder = "Template name";
  nameInput.setAttribute("aria-label", "Template name");
  nameInput.style.cssText =
    "flex:1;min-width:0;padding:5px 8px;border-radius:6px;border:1px solid currentColor;" +
    "background:transparent;color:inherit;font-size:12px;opacity:.8";
  const save = button("Save current", "Save the active chart as a template", () => {
    if (!workspaceRef) {
      setStatus("Open a chart first.");
      return;
    }
    const template = captureTemplate(nameInput.value, workspaceRef);
    if (!template) {
      setStatus("Name the template first.");
      nameInput.focus();
      return;
    }
    setStatus(`Saved “${template.name}”.`);
    saveTemplate(template);
    nameInput.value = "";
  }, true);
  saveRow.append(nameInput, save);

  const list = document.createElement("div");
  list.style.cssText = "display:flex;flex-direction:column;gap:2px";
  list.dataset.templateList = "";
  if (!templates.length) {
    const empty = document.createElement("p");
    empty.style.cssText = "opacity:.55;margin:6px 2px";
    empty.textContent = "No templates yet. Dial in indicators, drawings or colors, then save the chart as a template and reuse it on any symbol.";
    list.append(empty);
  }
  for (const template of templates) {
    const row = document.createElement("div");
    row.dataset.templateRow = template.name;
    row.style.cssText = "display:flex;align-items:center;gap:6px;padding:5px 4px;border-radius:6px";
    row.addEventListener("mouseenter", () => { row.style.background = "color-mix(in srgb, currentColor 10%, transparent)"; });
    row.addEventListener("mouseleave", () => { row.style.background = "transparent"; });

    const label = document.createElement("div");
    label.style.cssText = "flex:1;min-width:0";
    const title = document.createElement("div");
    title.textContent = template.name;
    title.style.cssText = "font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    const sub = document.createElement("div");
    sub.textContent = meta(template);
    sub.style.cssText = "opacity:.55;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
    label.append(title, sub);

    const apply = button("Apply", `Apply “${template.name}” to the active chart`, () => {
      const count = applyTemplate(template, workspaceRef);
      setStatus(count ? `Applied “${template.name}”.` : "Open a chart first.");
    });
    const all = button("All", `Apply “${template.name}” to every chart`, () => {
      if (!workspaceRef?.active) return;
      const count = applyTemplate(template, workspaceRef, { all: true });
      setStatus(count > 1
        ? `Applied “${template.name}” to ${count} charts.`
        : `Applied “${template.name}”.`);
    });
    all.title = `Apply “${template.name}” to every chart`;
    const remove = button("×", `Delete “${template.name}”`, () => {
      setStatus(`Deleted “${template.name}”.`);
      deleteTemplate(template.id);
    });
    remove.style.opacity = ".5";
    row.append(label, apply, all, remove);
    list.append(row);
  }

  const footer = document.createElement("div");
  footer.style.cssText = "display:flex;gap:6px;border-top:1px solid color-mix(in srgb, currentColor 18%, transparent);padding-top:8px";
  const exportButton = button("Export", "Download every template as JSON", () => {
    const blob = new Blob([exportTemplatesDocument()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "omega-chart-templates.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const importLabel = document.createElement("label");
  importLabel.textContent = "Import";
  importLabel.title = "Load templates from a JSON file";
  importLabel.style.cssText =
    "border:1px solid currentColor;opacity:.75;border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer";
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "application/json,.json";
  fileInput.setAttribute("aria-label", "Import templates file");
  fileInput.style.display = "none";
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const incoming = importTemplatesDocument(await file.text());
    if (!incoming.length) {
      setStatus("That file has no templates.");
      return;
    }
    setStatus(`Imported ${incoming.length} template${incoming.length === 1 ? "" : "s"}.`);
    mergeTemplates(incoming);
    fileInput.value = "";
  });
  importLabel.append(fileInput);
  footer.append(exportButton, importLabel);

  body.append(saveRow, status, list, footer);
}

function refreshBodies(): void {
  for (const body of mountedBodies) renderBody(body);
}

/** Registers the panel once per app load; safe to call on every chart mount. */
export function ensureTemplatesPanel(): void {
  if (registered) return;
  registered = true;
  registerIcon(ICON_ID, TEMPLATE_ICON);
  registerSidePanel({
    id: PANEL_ID,
    title: "Templates",
    icon: ICON_ID,
    order: 35,
    width: 280,
    resizable: true,
    minWidth: 220,
    maxWidth: 420,
    placement: "column",
    mount: (_ctx, body): SidePanelHandle => {
      renderBody(body);
      return {
        destroy: () => {
          mountedBodies.delete(body);
          body.textContent = "";
        },
      };
    },
  });
}

export function removeTemplatesPanel(): void {
  if (!registered) return;
  registered = false;
  mountedBodies = new Set();
  unregisterSidePanel(PANEL_ID);
}
