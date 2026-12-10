import { describe, expect, it, vi } from "vitest";
import type { ScriptRunResult } from "@luxalgo/vela";
import { CHART_LIBRARY } from "../chartLibrary";
import {
  buildPineManifest,
  createPineEngine,
  DEFAULT_PINE_CATEGORY,
  PINE_LANGUAGE,
  runPineScript,
  type PineChart,
  type PineManifestEntry,
} from "../pineIndicators";

const row = (over: Partial<Parameters<typeof buildPineManifest>[0][number]> = {}) => ({
  id: over.id ?? "x",
  name: over.name ?? "X",
  category: over.category ?? "Trend",
  description: over.description ?? "",
  script: over.script ?? `//@version=5\nindicator("${over.name ?? "X"}")`,
});

const names = (entries: PineManifestEntry[]) => entries.map((entry) => entry.name);

describe("buildPineManifest", () => {
  it("carries every catalog script, in order, as a Pine entry the picker can list", () => {
    const entries = buildPineManifest();
    expect(names(entries).slice(0, CHART_LIBRARY.length)).toEqual(
      CHART_LIBRARY.slice(0, entries.length).map((entry) => entry.name),
    );
    expect(entries).toHaveLength(new Set(CHART_LIBRARY.map((entry) => entry.name)).size);
    for (const entry of entries) {
      expect(entry.language).toBe(PINE_LANGUAGE);
      expect(entry.script.startsWith("//@version=5")).toBe(true);
      expect(entry.category).toBeTruthy();
    }
  });

  it("adds nothing to a fresh chart unless the host asks", () => {
    expect(buildPineManifest().some((entry) => entry.enabled)).toBe(false);
  });

  it("enables exactly the requested ids", () => {
    const first = CHART_LIBRARY[0]!;
    const entries = buildPineManifest(CHART_LIBRARY, { enabledIds: [first.id] });
    expect(entries.filter((entry) => entry.enabled).map((entry) => entry.name)).toEqual([first.name]);
  });

  it("drops rows without a name or source, and keeps the first of a repeated name", () => {
    const entries = buildPineManifest([
      row({ id: "a", name: "A" }),
      row({ id: "b", name: "" }),
      row({ id: "c", name: "C", script: "   " }),
      row({ id: "d", name: "A", script: '//@version=5\nindicator("second A")' }),
    ]);
    expect(names(entries)).toEqual(["A"]);
    expect(entries[0]!.script).toContain('indicator("A")');
  });

  it("falls back to a generic category and trims the name", () => {
    const entries = buildPineManifest([row({ id: "a", name: "  Spaced  ", category: "" })]);
    expect(entries[0]).toMatchObject({ name: "Spaced", category: DEFAULT_PINE_CATEGORY });
  });

  it("can carry a language the host registered under another key", () => {
    const entries = buildPineManifest([row()], { language: "pinescript" });
    expect(entries[0]!.language).toBe("pinescript");
  });
});

describe("createPineEngine", () => {
  it("returns a fresh engine per call, so cells never share state", () => {
    const engine = createPineEngine();
    expect(engine).not.toBe(createPineEngine());
    expect(engine).toBeInstanceOf(Object);
  });
});

describe("runPineScript", () => {
  const result = (over: Partial<ScriptRunResult>): ScriptRunResult => ({
    ok: true,
    run: null,
    error: null,
    onUpdate: () => () => {},
    remove: () => {},
    ...over,
  });

  it("reports a successful run and hands the result back", async () => {
    const value = result({ ok: true });
    const chart = { runScript: vi.fn(async () => value) } as unknown as PineChart;
    const outcome = await runPineScript(chart, "//@version=5\nindicator('ok')");
    expect(outcome).toEqual({ ok: true, result: value });
    expect(outcome.message).toBeUndefined();
  });

  it("turns a compile failure into a message instead of throwing", async () => {
    const chart = {
      runScript: vi.fn(async () => result({ ok: false, error: new Error("  undeclared identifier  ") })),
    } as unknown as PineChart;
    const outcome = await runPineScript(chart, "//@version=5\nplot(nope)");
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toBe("undeclared identifier");
    expect(outcome.result).toBeNull();
  });

  it("still has something to say when the failure carries no message", async () => {
    const chart = { runScript: vi.fn(async () => result({ ok: false, error: null })) } as unknown as PineChart;
    const outcome = await runPineScript(chart, "");
    expect(outcome).toMatchObject({ ok: false, message: "Pine Script failed" });
  });

  it("passes the indicator options through untouched", async () => {
    const runScript = vi.fn(async () => result({ ok: true }));
    const chart = { runScript } as unknown as PineChart;
    await runPineScript(chart, "src", { id: "vibe.rsi", inputs: { Length: 21 }, language: "pine" });
    expect(runScript).toHaveBeenCalledWith("src", { id: "vibe.rsi", inputs: { Length: 21 }, language: "pine" });
  });
});
