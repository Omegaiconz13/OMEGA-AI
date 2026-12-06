import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Cpu, Loader2, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { api, type LLMSettings, type SessionModelSelection } from "@/lib/api";
import { effortLabelKey } from "@/lib/reasoningEffort";
import { cn } from "@/lib/utils";

/**
 * The model and reasoning-effort pickers that ride on the chat input. By
 * default they patch the saved LLM settings; a session-aware caller can pass
 * the session selection callbacks instead. They also support a borderless
 * `plain` appearance for placement beside the composer.
 *
 * `runtime` overrides (provider/model/effort of the message being streamed)
 * win the DISPLAY while present — a dropdown that edits defaults must not lie
 * about what is actually running.
 */
export function ModelEffortControls({
  runtimeProvider,
  runtimeModel,
  runtimeReasoningEffort,
  sessionModel,
  onSelectionChange,
  onClearSelection,
  showProvider = false,
  appearance = "chip",
  className,
}: {
  runtimeProvider?: string;
  runtimeModel?: string;
  runtimeReasoningEffort?: string;
  /** A session-level override. When set, changes apply to this chat only. */
  sessionModel?: SessionModelSelection | null;
  onSelectionChange?: (selection: { provider: string; model: string; reasoning_effort: string }) => void | Promise<void>;
  onClearSelection?: () => void | Promise<void>;
  /** Show a provider picker beside the model and effort chips. */
  showProvider?: boolean;
  /** `plain` drops the bordered chip frames for an inline side rail. */
  appearance?: "chip" | "plain";
  className?: string;
}) {
  const { t } = useTranslation();
  const [settings, setSettings] = useState<LLMSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [openMenu, setOpenMenu] = useState<"provider" | "model" | "effort" | null>(null);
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

  const sessionSelection = sessionModel?.source === "session" ? sessionModel : null;
  const provider = useMemo(
    () => settings?.providers.find((item) => item.name === (sessionSelection?.provider || runtimeProvider || settings.provider)),
    [settings, sessionSelection, runtimeProvider],
  );

  const displayModel = sessionSelection?.model || runtimeModel || settings?.model_name || t("agent.unknownModel");
  const providerId = provider?.name || sessionSelection?.provider || runtimeProvider || settings?.provider || "";
  const providerLabel = provider?.label || providerId || t("agent.unknownProvider");
  const effortValue = sessionSelection?.reasoning_effort !== undefined && sessionSelection?.reasoning_effort !== null
    ? sessionSelection.reasoning_effort
    : runtimeReasoningEffort !== undefined && runtimeReasoningEffort !== null
      ? runtimeReasoningEffort
      : settings?.reasoning_effort ?? "";
  const effortKey = effortLabelKey(effortValue);
  const displayEffort = effortValue === "" || !effortKey
    ? t("settings.providerDefault")
    : t(effortKey);

  const modelOptions = useMemo(() => {
    const names = [
      displayModel,
      provider?.default_model,
      ...(provider?.model_options ?? []),
    ].filter(Boolean) as string[];
    return [...new Set(names)];
  }, [displayModel, provider]);

  const effortOptions = useMemo(() => {
    const levels = provider?.reasoning_efforts?.length
      ? provider.reasoning_efforts
      : ["low", "medium", "high"];
    return ["", ...levels];
  }, [provider]);

  const patch = async (changes: { model_name?: string; reasoning_effort?: string }) => {
    if (!settings) return;
    const nextModel = changes.model_name ?? displayModel;
    const nextEffort = changes.reasoning_effort !== undefined ? changes.reasoning_effort : effortValue;
    setSaving(true);
    try {
      if (onSelectionChange) {
        await onSelectionChange({
          provider: providerId || settings.provider,
          model: nextModel,
          reasoning_effort: nextEffort,
        });
        setOpenMenu(null);
        return;
      }
      const updated = await api.updateLLMSettings({
        provider: settings.provider,
        model_name: nextModel,
        base_url: settings.base_url,
        temperature: settings.temperature,
        timeout_seconds: settings.timeout_seconds,
        max_retries: settings.max_retries,
        reasoning_effort: nextEffort,
      });
      setSettings(updated);
      setOpenMenu(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("settings.unknownError"));
    } finally {
      setSaving(false);
    }
  };

  const selectProvider = async (name: string) => {
    if (!settings) return;
    const nextProvider = settings.providers.find((item) => item.name === name);
    const nextModel = nextProvider?.model_options?.[0] || nextProvider?.default_model || settings.model_name;
    setSaving(true);
    try {
      if (onSelectionChange) {
        await onSelectionChange({ provider: name, model: nextModel, reasoning_effort: "" });
      } else {
        const updated = await api.updateLLMSettings({
          provider: name,
          model_name: nextModel,
          base_url: nextProvider?.default_base_url || settings.base_url,
          temperature: settings.temperature,
          timeout_seconds: settings.timeout_seconds,
          max_retries: settings.max_retries,
          reasoning_effort: "",
        });
        setSettings(updated);
      }
      setOpenMenu(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("settings.unknownError"));
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return null;

  const chipClass = appearance === "plain"
    ? "inline-flex h-9 items-center gap-1 rounded-md px-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 md:h-7 md:px-1 md:text-[11px]"
    : "inline-flex h-11 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/35 px-2.5 text-[11px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 md:h-7 md:px-2";
  const menuClass = "absolute bottom-full z-50 mb-1.5 min-w-44 rounded-lg border border-border/70 bg-popover p-1 shadow-lg";

  return (
    <div ref={rootRef} className={cn("relative flex min-w-0 flex-wrap items-center gap-1.5", appearance === "plain" && "gap-0.5", className)}>
      {showProvider && (
        <div className="relative">
          <button
            type="button"
            aria-haspopup="listbox"
            aria-expanded={openMenu === "provider"}
            aria-label={t("agent.provider")}
            disabled={saving}
            onClick={() => setOpenMenu((open) => (open === "provider" ? null : "provider"))}
            className={cn(chipClass, "min-w-0 max-w-[min(13rem,58vw)] max-sm:w-9 max-sm:max-w-none max-sm:justify-center max-sm:px-0")}
          >
            <Settings2 className="h-3 w-3 shrink-0 sm:hidden" aria-hidden="true" />
            <span className="truncate max-sm:hidden" title={providerLabel}>{providerLabel}</span>
            <ChevronDown className={cn("h-3 w-3 shrink-0 transition-transform max-sm:hidden", openMenu === "provider" && "rotate-180")} aria-hidden="true" />
          </button>
          {openMenu === "provider" && (
            <ul role="listbox" aria-label={t("agent.provider")} className={cn(menuClass, "max-h-72 overflow-y-auto")}>
              {settings.providers.map((item) => (
                <li key={item.name}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={item.name === providerId}
                    onClick={() => void selectProvider(item.name)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-muted hover:text-foreground md:min-h-0"
                  >
                    <span className="min-w-0 flex-1 truncate text-start">{item.label}</span>
                    {item.name === providerId && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {/* Model */}
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={openMenu === "model"}
          aria-label={t("settings.model")}
          disabled={saving}
          onClick={() => setOpenMenu((open) => (open === "model" ? null : "model"))}
          className={cn(chipClass, "min-w-0 max-w-[min(14rem,60vw)] max-sm:max-w-[8rem]")}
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
                  aria-selected={name === displayModel}
                  onClick={() => void patch({ model_name: name })}
                  className="flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs hover:bg-muted hover:text-foreground md:min-h-0"
                >
                  <span className="min-w-0 flex-1 truncate text-start font-mono">{name}</span>
                  {name === displayModel && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                </button>
              </li>
            ))}
            {sessionModel?.source === "session" && onClearSelection && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    void onClearSelection();
                  }}
                  className="mt-1 flex min-h-11 w-full items-center rounded-md border-t border-border/60 px-2 pt-2 text-start text-[11px] text-muted-foreground hover:text-foreground md:min-h-0"
                >
                  {t("agent.useInheritedModel")}
                </button>
              </li>
            )}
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
