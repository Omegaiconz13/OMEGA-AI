import type { ScriptRunResult, Vela } from "@luxalgo/vela";
import { CHART_LIBRARY, type ChartLibraryEntry } from "./chartLibrary";
import { createPineEngine } from "./pineEngine";

/** The workspace engine: the shared factory, with the host's strategy props. */
export { createPineEngine };

/**
 * The Pine Script side of the chart: the engine every cell runs, and the catalog
 * delivered to the workspace as an `indicators` manifest so the shell's own
 * Indicators picker lists the scripts (a `pid`-less side panel would be a second,
 * divergent menu — see the `adding-vela-indicators` skill).
 *
 * Entries are `enabled: false` on purpose: the manifest is a LIBRARY, not a set of
 * studies to stamp onto every fresh cell. Nothing is computed until a reader picks
 * a script, and each cell's choice is its own.
 */
export const PINE_LANGUAGE = "pine";

/** Picker group for a catalog row that names none. */
export const DEFAULT_PINE_CATEGORY = "Indicators";

/** One row of the workspace `indicators` manifest, structurally what Vela accepts. */
export interface PineManifestEntry {
  name: string;
  script: string;
  language: string;
  enabled: boolean;
  category?: string;
}

export interface PineManifestOptions {
  /** Catalog ids the chart should add at startup (default: none). */
  enabledIds?: readonly string[];
  /** Engine language, for a runtime registered under another name. */
  language?: string;
}

/**
 * The catalog as a manifest the workspace accepts.
 *
 * Rows are keyed by `name` in the picker, so a script that repeats a name is
 * dropped rather than shadowing the first one; a row with no source is a dead
 * menu entry and never ships.
 */
export function buildPineManifest(
  library: readonly ChartLibraryEntry[] = CHART_LIBRARY,
  options: PineManifestOptions = {},
): PineManifestEntry[] {
  const enabled = new Set(options.enabledIds ?? []);
  const language = options.language ?? PINE_LANGUAGE;
  const seen = new Set<string>();
  const entries: PineManifestEntry[] = [];
  for (const row of library) {
    const name = row.name?.trim();
    const script = row.script?.trim();
    if (!name || !script || seen.has(name)) continue;
    seen.add(name);
    const category = row.category?.trim() || DEFAULT_PINE_CATEGORY;
    entries.push({
      name,
      script,
      language,
      enabled: enabled.has(row.id),
      category,
    });
  }
  return entries;
}

/** What a script run left behind, flattened for a caller that only shows a message. */
export interface PineRunOutcome {
  ok: boolean;
  /** A readable failure, ready for a toast; undefined when the run succeeded. */
  message?: string;
  /** The full result — `run`, `onUpdate`, `remove` — or null when nothing ran. */
  result: ScriptRunResult | null;
}

/** The one chart method this module needs. */
export type PineChart = Pick<Vela, "runScript">;

/**
 * Run a script and report its first computation.
 *
 * `chart.runScript` never rejects: a compile or runtime failure resolves with
 * `ok: false` and the indicator is already off the chart, so the failure only has
 * to reach the reader. Without this, a script that cannot compile is a menu click
 * that appears to do nothing.
 */
export async function runPineScript(
  chart: PineChart,
  source: string,
  options: Parameters<Vela["runScript"]>[1] = {},
): Promise<PineRunOutcome> {
  const result = await chart.runScript(source, options);
  if (result.ok) return { ok: true, result };
  const message = result.error?.message?.trim() || "Pine Script failed";
  return { ok: false, message, result: null };
}
