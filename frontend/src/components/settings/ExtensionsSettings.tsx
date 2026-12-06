import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Blocks,
  BookOpen,
  Cable,
  Check,
  Copy,
  FolderOpen,
  Loader2,
  Puzzle,
  RefreshCw,
  Search,
  Terminal,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";
import { McpServerManager } from "@/components/settings/McpServerManager";
import { api, type ExtensionsResponse } from "@/lib/api";
import { cn } from "@/lib/utils";

type Tab = "mcp" | "skills" | "plugins" | "client";

const TABS: { id: Tab; icon: typeof Blocks; label: string; fallback: string }[] = [
  { id: "mcp", icon: Cable, label: "settings.extTabMcp", fallback: "MCP servers" },
  { id: "skills", icon: BookOpen, label: "settings.extTabSkills", fallback: "Skills" },
  { id: "plugins", icon: Puzzle, label: "settings.extTabPlugins", fallback: "Connectors" },
  { id: "client", icon: Terminal, label: "settings.extTabClient", fallback: "Use as MCP server" },
];

function SummaryTile({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-md border bg-card px-3 py-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums">{value}</p>
      <p className="text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function SkillsPanel({ data }: { data: ExtensionsResponse }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const categories = useMemo(
    () => Array.from(new Set(data.skills.map((skill) => skill.category))).sort(),
    [data.skills],
  );
  const skills = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.skills.filter((skill) => {
      if (category !== "all" && skill.category !== category) return false;
      if (!needle) return true;
      return `${skill.name} ${skill.description} ${skill.category}`.toLowerCase().includes(needle);
    });
  }, [category, data.skills, query]);

  return (
    <div className="rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold">
            {t("settings.skillsTitle", { defaultValue: "Agent skills" })}
          </h3>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {t("settings.skillsDesc", {
              defaultValue: "Reusable research and analysis procedures the agent discovers automatically. Bundled skills ship with Vibe-Trading; user skills override them.",
            })}
          </p>
        </div>
        <span className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground">
          {t("settings.skillsCount", { defaultValue: "{{count}} installed", count: data.skills.length })}
        </span>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{t("settings.skillsSearch", { defaultValue: "Search skills" })}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            className="w-full rounded-md border bg-background py-2 ps-9 pe-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("settings.skillsSearch", { defaultValue: "Search skills" })}
          />
        </label>
        <label className="sm:w-52">
          <span className="sr-only">{t("settings.skillsFilter", { defaultValue: "Filter by category" })}</span>
          <select
            className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="all">{t("settings.skillsAllCategories", { defaultValue: "All categories" })}</option>
            {categories.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 max-h-[30rem] divide-y overflow-y-auto rounded-md border">
        {skills.map((skill) => (
          <div key={`${skill.source}:${skill.name}`} className="min-w-0 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-mono text-sm font-medium">{skill.name}</h4>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                {skill.category}
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px]",
                  skill.source === "user" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                )}
              >
                {skill.source === "user"
                  ? t("settings.skillsUser", { defaultValue: "user" })
                  : t("settings.skillsBundled", { defaultValue: "bundled" })}
              </span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{skill.description || "—"}</p>
          </div>
        ))}
        {skills.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {t("settings.skillsNoMatch", { defaultValue: "No skills match that filter." })}
          </p>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {t("settings.skillsUserHint", {
          defaultValue: "Add your own skill folders under {{directory}}. They are picked up on the next agent session.",
          directory: data.skills_directory,
        })}
      </p>
    </div>
  );
}

function PluginsPanel({ data }: { data: ExtensionsResponse }) {
  const { t } = useTranslation();

  return (
    <div className="rounded-lg border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold">
            {t("settings.pluginsTitle", { defaultValue: "Local connector plugins" })}
          </h3>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {t("settings.pluginsDesc", {
              defaultValue: "Read-only broker adapters installed on this computer. They can read accounts and positions, but they cannot place orders.",
            })}
          </p>
        </div>
        <Link
          to="/portfolio"
          className="rounded-md border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          {t("settings.pluginsManage", { defaultValue: "Manage connections" })}
        </Link>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
        <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="font-medium text-foreground">{t("settings.pluginsFolder", { defaultValue: "Plugin folder" })}</span>
        <code className="break-all font-mono">{data.plugin_directory}</code>
      </div>

      <div className="mt-3 grid gap-2">
        {data.plugins.map((plugin) => (
          <article key={plugin.profile_id} className="rounded-md border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold">{plugin.label}</h4>
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                {plugin.profile_id}
              </span>
              <span className="rounded-full border px-2 py-0.5 text-[10px] text-muted-foreground">
                {plugin.connector}
              </span>
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-muted-foreground">{plugin.directory}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t("settings.pluginsCredentials", {
                defaultValue: "{{count}} credential fields · read-only access",
                count: plugin.credential_fields.length,
              })}
            </p>
          </article>
        ))}
        {data.plugins.length === 0 && (
          <div className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
            <p>{t("settings.pluginsEmpty", { defaultValue: "No local connector plugins installed." })}</p>
            <p className="mt-1 text-xs">
              {t("settings.pluginsEmptyHint", {
                defaultValue: "Drop a connector plugin into the folder above, then reopen its connection in Portfolio.",
              })}
            </p>
          </div>
        )}
      </div>

      {data.plugin_errors.length > 0 && (
        <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3">
          <p className="flex items-center gap-2 text-xs font-medium text-warning">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {t("settings.pluginsErrors", { defaultValue: "Some plugin folders could not be loaded" })}
          </p>
          <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
            {data.plugin_errors.map((error) => (
              <li key={error.directory} className="break-words">
                <span className="font-mono">{error.directory}</span>: {error.error}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ClientPanel({ data }: { data: ExtensionsResponse }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const snippet = JSON.stringify(data.mcp_plugin.config, null, 2);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      toast.success(t("settings.mcpCopied", { defaultValue: "Configuration copied." }));
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error(t("settings.mcpCopyFailed", { defaultValue: "Could not copy the configuration." }));
    }
  };

  return (
    <div className="rounded-lg border bg-card p-4 sm:p-5">
      <div className="space-y-1">
        <h3 className="text-base font-semibold">
          {t("settings.clientTitle", { defaultValue: "Use Vibe-Trading from another MCP client" })}
        </h3>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t("settings.clientDesc", {
            defaultValue: "This is the opposite direction: expose Vibe-Trading's research, backtest, market-data, and portfolio tools to Claude, Cursor, or any MCP-compatible client.",
          })}
        </p>
      </div>

      <div className="mt-4 rounded-md border bg-muted/20 p-3">
        <p className="text-xs font-medium text-muted-foreground">
          {t("settings.clientStdio", { defaultValue: "Local stdio plugin" })}
        </p>
        <pre className="mt-2 overflow-x-auto rounded bg-background p-3 font-mono text-xs">{snippet}</pre>
        <button
          type="button"
          onClick={() => void copy()}
          className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground md:min-h-0"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied ? t("settings.mcpCopiedShort", { defaultValue: "Copied" }) : t("settings.mcpCopy", { defaultValue: "Copy config" })}
        </button>
      </div>

      <div className="mt-3 rounded-md border bg-muted/20 p-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">{t("settings.clientHttp", { defaultValue: "Remote HTTP transport" })}</p>
        <code className="mt-1 block overflow-x-auto rounded bg-background p-2 font-mono">{data.mcp_plugin.command} --transport http</code>
        <p className="mt-1">
          {t("settings.clientHttpHint", {
            defaultValue: "Start it alongside the app when another computer or container needs to reach the MCP endpoint.",
          })}
        </p>
      </div>
    </div>
  );
}

export function ExtensionsSettings() {
  const { t } = useTranslation();
  const [data, setData] = useState<ExtensionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("mcp");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.getExtensions());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 rounded-lg border bg-card p-5 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        {t("settings.extensionsLoading", { defaultValue: "Loading extensions…" })}
      </div>
    );
  }

  if (error && !data) {
    return (
      <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm">
        <p className="font-medium text-destructive">
          {t("settings.extensionsError", { defaultValue: "Extensions could not be loaded." })}
        </p>
        <p className="mt-1 text-destructive/90">{error}</p>
        <button type="button" onClick={() => void load()} className="mt-3 rounded-md border px-3 py-2 text-xs font-medium hover:bg-background">
          {t("common.retry", { defaultValue: "Retry" })}
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <SummaryTile
          label={t("settings.extMcpCount", { defaultValue: "MCP servers" })}
          value={data.mcp_servers.length}
          hint={t("settings.extMcpCountHint", { defaultValue: "external tool servers" })}
        />
        <SummaryTile
          label={t("settings.extSkillCount", { defaultValue: "Skills" })}
          value={data.skills.length}
          hint={t("settings.extSkillCountHint", { defaultValue: "research procedures" })}
        />
        <SummaryTile
          label={t("settings.extPluginCount", { defaultValue: "Connectors" })}
          value={data.plugins.length}
          hint={t("settings.extPluginCountHint", { defaultValue: "local read-only plugins" })}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label={t("settings.extensions", { defaultValue: "Extensions" })} className="flex flex-wrap gap-1 rounded-lg border bg-muted/30 p-1">
          {TABS.map(({ id, icon: Icon, label, fallback }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                tab === id
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t(label, { defaultValue: fallback })}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          aria-label={t("settings.extensionsRefresh", { defaultValue: "Refresh extensions" })}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
          {t("settings.extensionsRefresh", { defaultValue: "Refresh" })}
        </button>
      </div>

      {tab === "mcp" && <McpServerManager data={data} onUpdate={setData} />}
      {tab === "skills" && <SkillsPanel data={data} />}
      {tab === "plugins" && <PluginsPanel data={data} />}
      {tab === "client" && <ClientPanel data={data} />}
    </div>
  );
}
