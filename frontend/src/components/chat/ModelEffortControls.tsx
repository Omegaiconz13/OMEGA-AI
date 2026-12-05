import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Cpu, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, type LLMSettings } from "@/lib/api";
import { effortLabelKey } from "@/lib/reasoningEffort";
import { cn } from "@/lib/utils";

/**
 * The model and reasoning-effort pickers that ride on the chat input: two
 * compact dropdowns that patch the saved LLM settings in place, so switching
 * model or effort before a run never detours through Settings.
 *
 * `runtime` overrides (provider/model/effort of the message being streamed)
 * win the DISPLAY while present — a dropdown that edits defaults must not lie
 * about what is actually running.
 */
export function ModelEffortControls({
  runtimeProvider,
  runtimeModel,
  runtimeReasoningEffort,
  className,
}: {
  runtimeProvider?: string;
  runtimeModel?: string;
  runtimeReasoningEffort?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<LLMSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [openMenu, setOpenMenu] = useState<"model" | "effort" | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void api.getLLMSettings().then((value) => { if (alive) setSettings(value); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!openMenu) return;
    const dismiss = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenMenu(null); };
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("touchstart", dismiss, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("touchstart", dismiss);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  const provider = useMemo(
    () => settings?.providers.find((item) => item.name === (runtimeProvider || settings.provider)),
    [settings, runtimeProvider],
  );

  const displayModel = runtimeModel || settings?.model_name || t("agent.unknownModel");
  const effortValue = runtimeReasoningEffort !== undefined && runtimeReasoningEffort !== null
    ? runtimeReasoningEffort
    : settings?.reasoning_effort ?? "";
  const effortKey = effortLabelKey(effortValue);
  const displayEffort = effortValue === "" || !effortKey
    ? t("settings.providerDefault")
    : t(effortKey);

  const modelOptions = useMemo(() => {
    const names = [
      settings?.model_name,
      provider?.default_model,
      ...(provider?.model_options ?? []),
    ].filter(Boolean) as string[];
    return [...new Set(names)];
  }, [settings, provider]);

  const effortOptions = useMemo(() => {
    const levels = provider?.reasoning_efforts?.length
      ? provider.reasoning_efforts
      : ["low", "medium", "high"];
    return ["", ...levels];
  }, [provider]);

  const patch = async (changes: { model_name?: string; reasoning_effort?: string }) => {
    if (!settings) return;
    setSaving(true);
    try {
      const updated = await api.updateLLMSettings({
        provider: settings.provider,
        model_name: changes.model_name ?? settings.model_name,
        base_url: settings.base_url,
        temperature: settings.temperature,
        timeout_seconds: settings.timeout_seconds,
        max_retries: settings.max_retries,
        reasoning_effort: changes.reasoning_effort !== undefined
          ? changes.reasoning_effort
          : (settings.reasoning_effort || undefined),
      });
      setSettings(updated);
      setOpenMenu(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("settings.unknownError"));
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return null;

  const chipClass = "inline-flex h-11 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/35 px-2.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 md:h-7 md:px-2";
  const menuClass = "absolute bottom-full z-50 mb-1.5 min-w-44 rounded-lg border border-border/70 bg-popover p-1 shadow-lg";

  return (
    <div ref={rootRef} className={cn("relative flex items-center gap-1.5", className)}>
      {/* Model */}
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={openMenu === "model"}
          aria-label={t("settings.model")}
          disabled={saving}
          onClick={() => setOpenMenu((open) => (open === "model" ? null : "model"))}
          className={cn(chipClass, "max-w-[min(14rem,60vw)]")}
        >
          {saving ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : null}
          <span className="truncate font-mono" title={displayModel}>{displayModel}</span>
          <ChevronDown className={cn("h-3 w-3 shrink-0 transition-transform", openMenu === "model" && "rotate-180")} aria-hidden="true" />
        </button>
        {openMenu === "model" && (
          <ul role="listbox" aria-label={t("settings.model")} className={menuClass}>
            {modelOptions.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  role="option"
                  aria-selected={name === settings.model_name}
                  onClick={() => void patch({ model_name: name })}
                  className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-muted hover:text-foreground md:min-h-0"
                >
                  <span className="min-w-0 flex-1 truncate text-start font-mono">{name}</span>
                  {name === settings.model_name && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Reasoning effort */}
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={openMenu === "effort"}
          aria-label={t("agent.reasoningStrength")}
          disabled={saving}
          onClick={() => setOpenMenu((open) => (open === "effort" ? null : "effort"))}
          className={chipClass}
        >
          <Cpu className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">{displayEffort}</span>
          <ChevronDown className={cn("h-3 w-3 shrink-0 transition-transform", openMenu === "effort" && "rotate-180")} aria-hidden="true" />
        </button>
        {openMenu === "effort" && (
          <ul role="listbox" aria-label={t("agent.reasoningStrength")} className={menuClass}>
            {effortOptions.map((level) => {
              const levelKey = effortLabelKey(level);
              const label = level === "" || !levelKey ? t("settings.providerDefault") : t(levelKey);
              return (
                <li key={level || "default"}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={level === effortValue}
                    onClick={() => void patch({ reasoning_effort: level })}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-muted hover:text-foreground md:min-h-0"
                  >
                    <span className="flex-1 text-start whitespace-nowrap">{label}</span>
                    {level === effortValue && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
