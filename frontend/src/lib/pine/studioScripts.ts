import { safeGet, safeRemove, safeSet } from "@/lib/storage";

// The Pine Studio's script shelf: what the editor opened, what the reader saved,
// and which chart id each script ran under. Chart ids are derived from the
// script id, so re-running an edited script updates the same legend row instead
// of stacking a second copy on the chart.

export interface StudioScript {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
}

/** localStorage key; versioned so a future shape can migrate instead of crash. */
export const STUDIO_STORAGE_KEY = "vibe.pine.studio.v1";

/** The `id` prefix the studio owns on a chart; nothing else in the app uses it. */
export const STUDIO_ID_PREFIX = "vibe.pine.";

const MAX_SCRIPTS = 40;
const MAX_CODE_LENGTH = 60_000;

export const DEFAULT_STUDIO_CODE = [
  "//@version=5",
  'indicator("My indicator", overlay=true)',
  'length = input.int(20, "Length")',
  'plot(ta.sma(close, length), "SMA")',
].join("\n");

/** The chart indicator id a saved script runs under. */
export function chartIdFor(scriptId: string): string {
  return `${STUDIO_ID_PREFIX}${scriptId}`;
}

/** The name a script declares in its `indicator()` / `strategy()` call. */
export function declaredTitle(code: string): string | null {
  const match = /(?:^|\n)\s*(?:indicator|strategy)\s*\(\s*(?:"([^"\n]*)"|'([^'\n]*)')/.exec(code);
  const title = match?.[1] ?? match?.[2];
  return title?.trim() ? title.trim() : null;
}

/** Scripts that open positions — what the studio labels a strategy. */
export function isStrategyCode(code: string): boolean {
  return /(^|\n)\s*strategy\s*\(/.test(code);
}

/**
 * `import user/library/version` needs a resolver the host supplies. The app
 * bundles none, so the editor says so up front rather than failing at prepare.
 */
export function importedLibraries(code: string): string[] {
  const paths: string[] = [];
  const pattern = /(?:^|\n)\s*import\s+([\w/]+)/g;
  let match = pattern.exec(code);
  while (match) {
    if (match[1]) paths.push(match[1]);
    match = pattern.exec(code);
  }
  return paths;
}

let counter = 0;

/** A fresh id: time-ordered enough to sort, unique within a session. */
function newId(): string {
  counter += 1;
  return `s${Date.now().toString(36)}${counter.toString(36)}`;
}

/** The first free `name`, suffixed `(2)`, `(3)`… so the shelf never shows twins. */
export function uniqueName(existing: StudioScript[], wanted: string): string {
  const taken = new Set(existing.map((script) => script.name));
  if (!taken.has(wanted)) return wanted;
  let suffix = 2;
  while (taken.has(`${wanted} (${suffix})`)) suffix += 1;
  return `${wanted} (${suffix})`;
}

export function createScript(existing: StudioScript[], code = DEFAULT_STUDIO_CODE): StudioScript {
  const wanted = declaredTitle(code) ?? "Untitled script";
  return {
    id: newId(),
    name: uniqueName(existing, wanted),
    code,
    updatedAt: Date.now(),
  };
}

/** Add or replace one script, newest edit wins, newest script first. */
export function saveScript(existing: StudioScript[], next: StudioScript): StudioScript[] {
  const stamped = { ...next, updatedAt: Date.now() };
  const rest = existing.filter((script) => script.id !== next.id);
  return [stamped, ...rest].slice(0, MAX_SCRIPTS);
}

export function deleteScript(existing: StudioScript[], id: string): StudioScript[] {
  return existing.filter((script) => script.id !== id);
}

function sanitize(value: unknown): StudioScript | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<StudioScript>;
  if (typeof record.id !== "string" || !record.id) return null;
  if (typeof record.code !== "string" || !record.code) return null;
  const name = typeof record.name === "string" && record.name.trim() ? record.name.trim() : "Untitled script";
  return {
    id: record.id,
    name,
    code: record.code.slice(0, MAX_CODE_LENGTH),
    updatedAt: typeof record.updatedAt === "number" ? record.updatedAt : 0,
  };
}

/** The saved shelf, newest first; an unreadable or foreign payload reads as empty. */
export function loadScripts(): StudioScript[] {
  const raw = safeGet(STUDIO_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitize)
      .filter((script): script is StudioScript => script !== null)
      .slice(0, MAX_SCRIPTS);
  } catch {
    return [];
  }
}

export function saveScripts(scripts: StudioScript[]): void {
  if (scripts.length === 0) {
    safeRemove(STUDIO_STORAGE_KEY);
    return;
  }
  safeSet(STUDIO_STORAGE_KEY, JSON.stringify(scripts.slice(0, MAX_SCRIPTS)));
}

/** Why the studio cannot run a script yet — translated by the panel, not here. */
export type ScriptProblem =
  | { kind: "empty" }
  | { kind: "declaration" }
  | { kind: "imports"; libraries: string[] };

/** What blocks a run, or null when the script can go to the chart. */
export function scriptProblem(code: string): ScriptProblem | null {
  if (!code.trim()) return { kind: "empty" };
  if (!/(^|\n)\s*(?:indicator|strategy)\s*\(/.test(code)) return { kind: "declaration" };
  const libraries = importedLibraries(code);
  if (libraries.length > 0) return { kind: "imports", libraries };
  return null;
}
