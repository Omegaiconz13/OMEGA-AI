import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Blocks, Cpu, Database, KeyRound, Loader2, MessageSquareMore, RefreshCw, RotateCcw, Save, Server, SlidersHorizontal, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { PasswordInput } from "@/components/common/PasswordInput";
import { SoftwareUpdateSettings } from "@/components/settings/SoftwareUpdateSettings";
import { ExtensionsSettings } from "@/components/settings/ExtensionsSettings";
import { ChannelSettings } from "@/components/settings/ChannelSettings";
import { CustomProviderManager } from "@/components/settings/CustomProviderManager";
import { ModelPicker } from "@/components/settings/ModelPicker";
import { HistoryStorageSettings } from "@/components/settings/HistoryStorageSettings";
import { SourcePrioritySettings } from "@/components/settings/SourcePrioritySettings";
import { api, gildataFeatures, type GildataFeature, isAuthRequiredError, type DataSourceSettings, type LLMProviderOption, type LLMSettings } from "@/lib/api";
import { getApiAuthKey, setApiAuthKey } from "@/lib/apiAuth";
import { effortLabelKey } from "@/lib/reasoningEffort";
import { cn } from "@/lib/utils";

interface LLMFormState {
  provider: string;
  model_name: string;
  base_url: string;
  temperature: number;
  timeout_seconds: number;
  max_retries: number;
  reasoning_effort: string;
}

const fieldClass =
  "w-full rounded-md border bg-background px-3 py-2 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:cursor-not-allowed disabled:opacity-60";
const labelClass = "text-sm font-medium";
const hintClass = "text-xs text-muted-foreground";

function toForm(settings: LLMSettings): LLMFormState {
  return {
    provider: settings.provider,
    model_name: settings.model_name,
    base_url: settings.base_url,
    temperature: settings.temperature,
    timeout_seconds: settings.timeout_seconds,
    max_retries: settings.max_retries,
    reasoning_effort: settings.reasoning_effort || "",
  };
}

type SettingsGroupId = "general" | "models" | "data" | "extensions" | "channels";
const SETTINGS_GROUP_IDS: SettingsGroupId[] = ["general", "models", "data", "extensions", "channels"];

function groupIdFromHash(hash: string): SettingsGroupId | null {
  const match = /^#settings-(\w+)$/.exec(hash);
  const id = match?.[1] as SettingsGroupId | undefined;
  return id && SETTINGS_GROUP_IDS.includes(id) ? id : null;
}

export function Settings() {
  const { t } = useTranslation();
  const isDesktop = window.vibeDesktop?.isDesktop === true;
  const [settings, setSettings] = useState<LLMSettings | null>(null);
  const [dataSettings, setDataSettings] = useState<DataSourceSettings | null>(null);
  const [form, setForm] = useState<LLMFormState | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelListHint, setModelListHint] = useState<string | null>(null);
  const [effortLevelsByModel, setEffortLevelsByModel] = useState<Record<string, string[]> | null>(null);
  const [modelLabels, setModelLabels] = useState<Record<string, string>>({});
  const [defaultEffortsByModel, setDefaultEffortsByModel] = useState<Record<string, string>>({});
  const [localApiKey, setLocalApiKeyState] = useState(() => getApiAuthKey());
  const [clearApiKey, setClearApiKey] = useState(false);
  const [tushareToken, setTushareToken] = useState("");
  const [clearTushareToken, setClearTushareToken] = useState(false);
  const [features, setFeatures] = useState<GildataFeature[]>([]);
  const [gildataToken, setGildataToken] = useState("");
  const [clearGildataToken, setClearGildataToken] = useState(false);
  const [lseApiKey, setLseApiKey] = useState("");
  const [clearLseApiKey, setClearLseApiKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dataSaving, setDataSaving] = useState(false);
  const [settingsLoadError, setSettingsLoadError] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<SettingsGroupId>(() => groupIdFromHash(window.location.hash) ?? "general");

  // Deep links (#settings-models) and back/forward keep the tabs in sync.
  useEffect(() => {
    const onHashChange = () => {
      const id = groupIdFromHash(window.location.hash);
      if (id) setActiveGroup(id);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const selectGroup = (id: SettingsGroupId) => {
    setActiveGroup(id);
    const hash = `#settings-${id}`;
    if (window.location.hash !== hash) {
      history.replaceState(null, "", hash);
    }
  };

  useEffect(() => {
    let alive = true;

    Promise.allSettled([
      api.getLLMSettings(),
      api.getDataSourceSettings(),
    ])
      .then(([llmResult, dataSourceResult]) => {
        if (!alive) return;

        if (llmResult.status === "fulfilled") {
          setSettings(llmResult.value);
          setForm(toForm(llmResult.value));
          setModelOptions(Array.from(new Set([
            llmResult.value.model_name,
            llmResult.value.providers.find((provider) => provider.name === llmResult.value.provider)?.default_model ?? "",
            ...(llmResult.value.providers.find((provider) => provider.name === llmResult.value.provider)?.model_options ?? []),
          ].filter(Boolean))));
        } else {
          const message = llmResult.reason instanceof Error
            ? llmResult.reason.message
            : t("settings.unknownError", { defaultValue: "Unknown error" });
          setSettingsLoadError(message);
          if (isAuthRequiredError(llmResult.reason)) {
            toast.error(message);
          } else {
            toast.error(t("settings.loadLlmSettingsFailed", { message }));
          }
        }

        if (dataSourceResult.status === "fulfilled") {
          setDataSettings(dataSourceResult.value);
          setFeatures(dataSourceResult.value.gildata_features ?? []);
        } else {
          const message = dataSourceResult.reason instanceof Error
            ? dataSourceResult.reason.message
            : t("settings.unknownError", { defaultValue: "Unknown error" });
          setSettingsLoadError(message);
          if (isAuthRequiredError(dataSourceResult.reason)) {
            toast.error(message);
          } else {
            toast.error(t("settings.loadDataSourceSettingsFailed", { message }));
          }
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [t]);

  const providers = settings?.providers ?? [];
  const selectedProvider = useMemo<LLMProviderOption | undefined>(
    () => providers.find((provider) => provider.name === form?.provider),
    [form?.provider, providers],
  );

  const applyProviderDefaults = (provider = selectedProvider) => {
    if (!provider || !form) return;
    setForm({
      ...form,
      model_name: provider.default_model,
      base_url: provider.default_base_url,
    });
    setModelOptions(Array.from(new Set([provider.default_model, ...(provider.model_options ?? [])])));
    setModelListHint(null);
    setEffortLevelsByModel(null);
    setModelLabels({});
    setDefaultEffortsByModel({});
  };

  const onProviderChange = (name: string) => {
    const provider = providers.find((item) => item.name === name);
    if (!provider || !form) return;
    setForm({
      ...form,
      provider: provider.name,
      model_name: provider.default_model,
      base_url: provider.default_base_url,
    });
    setApiKey("");
    setClearApiKey(false);
    setModelOptions(Array.from(new Set([provider.default_model, ...(provider.model_options ?? [])])));
    setModelListHint(null);
    setEffortLevelsByModel(null);
    setModelLabels({});
    setDefaultEffortsByModel({});
  };

  // The provider the form shows now; a model list answering for an earlier one
  // (the CLI can take seconds) must not overwrite the current options.
  const currentProviderRef = useRef(form?.provider);
  currentProviderRef.current = form?.provider;

  const refreshModels = async ({ refresh }: { refresh: boolean }) => {
    if (!form || !selectedProvider) return;
    const requestedProvider = form.provider;
    setModelsLoading(true);
    setModelListHint(null);
    try {
      const result = await api.listLLMModels({
        provider: form.provider,
        base_url: form.base_url,
        api_key: apiKey.trim() || undefined,
        refresh,
      });
      if (currentProviderRef.current !== requestedProvider) return;
      setModelOptions(Array.from(new Set([
        form.model_name,
        selectedProvider.default_model,
        ...(selectedProvider.model_options ?? []),
        ...result.models,
      ].filter(Boolean))));
      setEffortLevelsByModel(result.effort_levels ?? null);
      setModelLabels(result.model_labels ?? {});
      setDefaultEffortsByModel(result.default_effort_levels ?? {});
      const warningMessages = {
        oauth_discovery_unsupported: t("settings.modelDiscoveryOauthUnsupported"),
        api_key_required: t("settings.modelDiscoveryApiKeyRequired"),
        model_list_unavailable: t("settings.modelDiscoveryUnavailable"),
      };
      setModelListHint(
        result.warning_code
          ? warningMessages[result.warning_code]
          : t("settings.modelsLoaded", { count: result.models.length }),
      );
    } catch (error) {
      if (currentProviderRef.current !== requestedProvider) return;
      setModelListHint(error instanceof Error ? error.message : t("settings.modelsLoadFailed"));
    } finally {
      setModelsLoading(false);
    }
  };

  // The CLI reports which models the login can run and the levels each accepts,
  // so fetch that as soon as the provider is shown rather than on a button press.
  const hasAutomaticModelList = selectedProvider?.automatic_model_list
    ?? (selectedProvider?.auth_type === "claude_cli" || selectedProvider?.name === "openai-codex");
  useEffect(() => {
    if (hasAutomaticModelList) void refreshModels({ refresh: false });
    // refreshModels reads the form at call time; re-run only when the provider changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAutomaticModelList, selectedProvider?.name]);

  // A model's own levels when the provider reports them, else the provider's.
  const visibleEffortLevels =
    (form && effortLevelsByModel?.[form.model_name]) ?? selectedProvider?.reasoning_efforts ?? [];
  // A level the selected model does not accept would be saved but never take
  // effect, so it is shown and saved as the provider default, with the reason.
  const unsupportedEffort =
    form?.reasoning_effort && !visibleEffortLevels.includes(form.reasoning_effort)
      ? form.reasoning_effort
      : null;
  const unsupportedEffortKey = unsupportedEffort ? effortLabelKey(unsupportedEffort) : undefined;

  const submitLocalApiKey = (event: FormEvent) => {
    event.preventDefault();
    setApiAuthKey(localApiKey);
    toast.success(t("settings.localApiKeySaved"));
    window.location.reload();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const desktop = window.vibeDesktop;
      const updated = await api.updateLLMSettings({
        ...form,
        reasoning_effort: unsupportedEffort ? "" : form.reasoning_effort,
        api_key: isDesktop ? undefined : apiKey.trim() || undefined,
        clear_api_key: isDesktop ? false : clearApiKey,
      });
      if (desktop && selectedProvider?.api_key_env && (apiKey.trim() || clearApiKey)) {
        await desktop.setCredential(
          selectedProvider.api_key_env,
          clearApiKey ? null : apiKey.trim(),
        );
      }
      setSettings(updated);
      setForm(toForm(updated));
      setApiKey("");
      setClearApiKey(false);
      toast.success(t("settings.llmSettingsSaved"));
      if (desktop && selectedProvider?.api_key_env && (apiKey.trim() || clearApiKey)) {
        toast.info(t("settings.desktopCredentialRestarting"));
        await desktop.restartBackend();
      }
    } catch (error) {
      toast.error(t("settings.saveLlmSettingsFailed", {
        message: error instanceof Error
          ? error.message
          : t("settings.unknownError", { defaultValue: "Unknown error" }),
      }));
    } finally {
      setSaving(false);
    }
  };

  const submitDataSources = async (event: FormEvent) => {
    event.preventDefault();
    setDataSaving(true);
    try {
      const desktop = window.vibeDesktop;
      const updated = await api.updateDataSourceSettings({
        tushare_token: isDesktop ? undefined : tushareToken.trim() || undefined,
        clear_tushare_token: isDesktop ? false : clearTushareToken,
        gildata_features: features,
        gildata_token: isDesktop ? undefined : gildataToken.trim() || undefined,
        clear_gildata_token: isDesktop ? false : clearGildataToken,
        lse_api_key: isDesktop ? undefined : lseApiKey.trim() || undefined,
        clear_lse_api_key: isDesktop ? false : clearLseApiKey,
      });
      if (desktop && (tushareToken.trim() || clearTushareToken)) {
        await desktop.setCredential(
          "TUSHARE_TOKEN",
          clearTushareToken ? null : tushareToken.trim(),
        );
      }
      if (desktop && (gildataToken.trim() || clearGildataToken)) {
        await desktop.setCredential(
          "GILDATA_TOKEN",
          clearGildataToken ? null : gildataToken.trim(),
        );
      }
      if (desktop && (lseApiKey.trim() || clearLseApiKey)) {
        await desktop.setCredential(
          "LSE_API_KEY",
          clearLseApiKey ? null : lseApiKey.trim(),
        );
      }
      setDataSettings(updated);
      setTushareToken("");
      setClearTushareToken(false);
      setGildataToken("");
      setClearGildataToken(false);
      setLseApiKey("");
      setClearLseApiKey(false);
      toast.success(t("settings.dataSourceSettingsSaved"));
      if (desktop && (tushareToken.trim() || clearTushareToken || gildataToken.trim() || clearGildataToken || lseApiKey.trim() || clearLseApiKey)) {
        toast.info(t("settings.desktopCredentialRestarting"));
        await desktop.restartBackend();
      }
    } catch (error) {
      toast.error(t("settings.saveDataSourceSettingsFailed", {
        message: error instanceof Error
          ? error.message
          : t("settings.unknownError", { defaultValue: "Unknown error" }),
      }));
    } finally {
      setDataSaving(false);
    }
  };

  const localApiAccessSection = (
    <form onSubmit={submitLocalApiKey} className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-4 space-y-1">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-brand" />
          <h2 className="text-base font-semibold">{t("settings.localApiAccess")}</h2>
        </div>
        <p className="text-sm text-muted-foreground">{t("settings.localApiAccessDesc")}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <label className="grid gap-2">
          <span className={labelClass}>{t("settings.serverApiKey")}</span>
          <PasswordInput
            value={localApiKey}
            onChange={(event) => setLocalApiKeyState(event.target.value)}
            className={fieldClass}
            placeholder={t("settings.storedInBrowser")}
            autoComplete="current-password"
          />
        </label>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center gap-2 self-end rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 md:min-h-0"
        >
          <Save className="h-4 w-4" />
          {t("settings.save")}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("settings.storedInBrowser")}</p>
    </form>
  );

  const settingsGroups: { id: SettingsGroupId; label: string; icon: typeof Sparkles }[] = [
    { id: "general", label: t("settings.groupGeneral"), icon: Sparkles },
    { id: "models", label: t("settings.groupModels"), icon: Cpu },
    { id: "data", label: t("settings.groupData"), icon: Database },
    { id: "extensions", label: t("settings.groupExtensions", { defaultValue: "Extensions" }), icon: Blocks },
    { id: "channels", label: t("settings.groupChannels"), icon: MessageSquareMore },
  ];

  const partnerSection = (
    <section className="rounded-lg border bg-card p-5">
      <h2 className="text-lg font-semibold">{t("gildata.partner")}</h2>
      <div className="mt-2 flex flex-wrap gap-4 text-sm text-brand underline">
        <a href="https://www.gildata.com/products/datamap" target="_blank" rel="noreferrer">{t("gildata.website")}</a>
        {dataSettings && <a href="#settings-data" onClick={() => selectGroup("data")}>{t("gildata.features")}</a>}
      </div>
    </section>
  );

  const groupNav = (
    <nav aria-label={t("settings.title")} className="min-w-0">
      <div className="flex flex-wrap gap-2 lg:sticky lg:top-6 lg:flex-col lg:gap-0.5 lg:border-s lg:border-border/50">
        {settingsGroups.map((group) => (
          <a
            key={group.id}
            href={`#settings-${group.id}`}
            aria-current={activeGroup === group.id ? "page" : undefined}
            onClick={(event) => {
              event.preventDefault();
              selectGroup(group.id);
            }}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 md:min-h-0 lg:min-h-10 lg:rounded-none lg:border-s-2 lg:border-transparent lg:ps-3",
              activeGroup === group.id
                ? "bg-brand/10 font-medium text-foreground lg:-ms-px lg:border-brand lg:bg-brand/5"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <group.icon className={cn("h-4 w-4 shrink-0", activeGroup === group.id ? "text-brand" : "text-muted-foreground")} aria-hidden="true" />
            <span className="truncate">{group.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );

  if (loading || !form || !settings || !dataSettings) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
        <PageHeader
 title={t("settings.title")}
 description={t("settings.subtitle")}
 />
        <div className="mt-6 grid gap-8 lg:grid-cols-[190px_minmax(0,1fr)]">
          {groupNav}
          <section id="settings-general" className="min-w-0 space-y-4">
            <div className="grid items-start gap-4 xl:grid-cols-2">
              <SoftwareUpdateSettings />
              {!isDesktop && localApiAccessSection}
            </div>
            <div className="flex min-h-32 items-center justify-center rounded-lg border bg-card p-5 text-sm text-muted-foreground">
              {settingsLoadError ? (
                <div className="text-center">
                  <div className="font-medium text-foreground">{t("settings.unavailable")}</div>
                  <div className="mt-1">{settingsLoadError}</div>
                </div>
              ) : (
                <>
                  <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  {t("settings.loading")}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  const usesManagedAuth = Boolean(
    selectedProvider?.auth_type && selectedProvider.auth_type !== "api_key",
  );
  const keyStatus = settings.api_key_configured
    ? t("settings.configured")
    : settings.api_key_required
      ? t("settings.keepCurrentKey")
      : usesManagedAuth && selectedProvider?.login_command
        ? t("settings.providerUsesManagedAuth", { command: selectedProvider.login_command })
        : t("settings.noApiKeyRequired");
  const apiKeyDisabled = !selectedProvider?.api_key_required || clearApiKey;
  const tushareStatus = dataSettings.tushare_token_configured
    ? t("settings.configured")
    : t("settings.keepCurrentToken");
  const gildataStatus = dataSettings.gildata_token_configured
    ? t("settings.configured")
    : t("settings.keepCurrentToken");
  const lseStatus = dataSettings.lse_api_key_configured
    ? t("settings.configured")
    : t("settings.keepCurrentToken");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <PageHeader
 title={t("settings.title")}
 description={t("settings.subtitle")}
 />

      <div className="mt-6 grid gap-8 lg:grid-cols-[190px_minmax(0,1fr)]">
        {/* Tab rail: five categories, sticky on desktop, a row of chips on
            phones. One category renders at a time, so the page is never a
            long scroll; the hash keeps deep links (#settings-models) working. */}
        {groupNav}

        <div className="min-w-0">
          {activeGroup === "general" && (
          <section id="settings-general" aria-label={t("settings.groupGeneral")} className="scroll-mt-6 space-y-4">
            <div className="grid items-start gap-4 xl:grid-cols-2">
              <SoftwareUpdateSettings />
              {!isDesktop && localApiAccessSection}
            </div>
          </section>
          )}

          {activeGroup === "models" && (
          <section id="settings-models" aria-label={t("settings.groupModels")} className="scroll-mt-6 space-y-4">
            <div className="space-y-2">
              <h3 className="text-lg font-semibold tracking-tight">{t("settings.llmSettings")}</h3>
              <p className="max-w-3xl text-sm text-muted-foreground">{t("settings.llmSettingsDesc")}</p>
            </div>

      {/* Column ratio matches the data-source section so the
          card seams align down the page. */}
      <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
        <section className="rounded-lg border bg-card p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-2">
            <Server className="h-4 w-4 text-brand" />
            <h2 className="text-base font-semibold">{t("settings.connection")}</h2>
          </div>

          <div className="grid gap-4">
            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.provider")}</span>
              <select
                value={form.provider}
                onChange={(event) => onProviderChange(event.target.value)}
                className={fieldClass}
              >
                {providers.map((provider) => (
                  <option key={provider.name} value={provider.name}>{provider.label}</option>
                ))}
              </select>
              <span className={hintClass}>
                {t("settings.providerChangeHint", {
                  defaultValue: "Changing providers updates the recommended model and endpoint.",
                })}
              </span>
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.model")}</span>
              <div className="flex flex-wrap gap-2">
                <ModelPicker
                  value={form.model_name}
                  options={modelOptions}
                  labels={modelLabels}
                  onChange={(modelName) => setForm({ ...form, model_name: modelName })}
                  ariaLabel={t("settings.model")}
                  optionsAriaLabel={t("settings.modelOptions")}
                />
                <button
                  type="button"
                  onClick={() => void refreshModels({ refresh: true })}
                  disabled={modelsLoading}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-2 rounded-md border px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60 md:min-h-0"
                  title={t("settings.loadModels")}
                >
                  {modelsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  <span className="hidden sm:inline">{t("settings.loadModels")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyProviderDefaults()}
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center gap-2 rounded-md border px-3 py-2 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground md:min-h-0"
                  title={t("settings.useProviderDefaults")}
                >
                  <RotateCcw className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("settings.useProviderDefaults")}</span>
                </button>
              </div>
              <span className={hintClass}>
                {modelListHint || t("settings.modelPickerHint")}
              </span>
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.baseUrl")}</span>
              <input
                value={form.base_url}
                onChange={(event) => setForm({ ...form, base_url: event.target.value })}
                className={fieldClass}
                placeholder={selectedProvider?.default_base_url}
                list={selectedProvider?.base_url_options?.length ? "llm-base-url-options" : undefined}
                disabled={usesManagedAuth}
              />
              {selectedProvider?.base_url_options?.length ? (
                <datalist id="llm-base-url-options">
                  {selectedProvider.base_url_options.map((baseUrl) => (
                    <option key={baseUrl} value={baseUrl} />
                  ))}
                </datalist>
              ) : null}
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>
                {usesManagedAuth
                  ? t("settings.authentication", { defaultValue: "Authentication" })
                  : t("settings.apiKey", { defaultValue: "API key" })}
              </span>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <PasswordInput
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  className={`${fieldClass} ps-9`}
                  placeholder={keyStatus}
                  autoComplete="current-password"
                  disabled={apiKeyDisabled}
                />
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <span className={hintClass}>{keyStatus}</span>
                {selectedProvider?.api_key_required ? (
                  <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={clearApiKey}
                      onChange={(event) => {
                        setClearApiKey(event.target.checked);
                        if (event.target.checked) setApiKey("");
                      }}
                      className="h-3.5 w-3.5 accent-primary"
                    />
                    {t("settings.clearApiKey")}
                  </label>
                ) : null}
              </div>
            </label>
          </div>
        </section>

        <section className="rounded-lg border bg-card p-5 shadow-sm">
          <div className="mb-5 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-brand" />
            <h2 className="text-base font-semibold">{t("settings.generation")}</h2>
          </div>

          <div className="grid gap-4">
            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.temperature")}</span>
              <input
                type="number"
                min={0}
                max={2}
                step={0.1}
                value={form.temperature}
                onChange={(event) => setForm({ ...form, temperature: Number(event.target.value) })}
                className={fieldClass}
              />
              <span className={hintClass}>{t("settings.temperatureDesc")}</span>
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.timeoutSeconds")}</span>
              <input
                type="number"
                min={1}
                max={3600}
                step={1}
                value={form.timeout_seconds}
                onChange={(event) => setForm({ ...form, timeout_seconds: Number(event.target.value) })}
                className={fieldClass}
              />
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.maxRetries")}</span>
              <input
                type="number"
                min={0}
                max={20}
                step={1}
                value={form.max_retries}
                onChange={(event) => setForm({ ...form, max_retries: Number(event.target.value) })}
                className={fieldClass}
              />
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.reasoningEffort")}</span>
              <select
                value={unsupportedEffort ? "" : form.reasoning_effort}
                onChange={(event) => setForm({ ...form, reasoning_effort: event.target.value })}
                className={fieldClass}
              >
                <option value="">{t("settings.providerDefault")}</option>
                {visibleEffortLevels.map((level) => {
                  const labelKey = effortLabelKey(level);
                  return (
                    <option key={level} value={level}>
                      {labelKey ? t(labelKey) : level}
                    </option>
                  );
                })}
              </select>
              <span className={hintClass}>{t("settings.reasoningEffortDesc")}</span>
              {form.provider === "openai-codex" && defaultEffortsByModel[form.model_name] && (
                <span className={hintClass}>
                  {t("settings.providerDefault")}:
                  {" "}{effortLabelKey(defaultEffortsByModel[form.model_name])
                    ? t(effortLabelKey(defaultEffortsByModel[form.model_name])!)
                    : defaultEffortsByModel[form.model_name]}
                </span>
              )}
              {unsupportedEffort && (
                <span className={hintClass}>
                  {t("settings.reasoningEffortReset", {
                    level: unsupportedEffortKey ? t(unsupportedEffortKey) : unsupportedEffort,
                  })}
                </span>
              )}
            </label>

            <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{t("settings.saved")}: </span>
              <span className="break-all font-mono">{settings.env_path}</span>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70 md:min-h-0"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {saving ? t("settings.saving") : t("settings.save")}
            </button>
          </div>
        </section>
      </form>

      <CustomProviderManager onActivated={() => {
        void api.getLLMSettings().then((value) => { setSettings(value); setForm(toForm(value)); });
      }} />
          </section>
          )}

          {activeGroup === "data" && (
          <section id="settings-data" aria-label={t("settings.groupData")} className="scroll-mt-6 space-y-4">

      <form onSubmit={submitDataSources} className="rounded-lg border bg-card p-5 shadow-sm">
        <div className="mb-5 space-y-1">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-brand" />
            <h2 className="text-base font-semibold">{t("settings.dataSourceSettings")}</h2>
          </div>
          <p className="text-sm text-muted-foreground">{t("settings.dataSourceSettingsDesc")}</p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
          <div className="grid gap-4">
            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.tushareToken")}</span>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <PasswordInput
                  value={tushareToken}
                  onChange={(event) => setTushareToken(event.target.value)}
                  className={`${fieldClass} ps-9`}
                  placeholder={tushareStatus}
                  autoComplete="current-password"
                  disabled={clearTushareToken}
                />
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <span className={hintClass}>
                  {t("settings.tushareTokenDesc", {
                    defaultValue: "Used for China A-share, futures, fund, and macro data. If unset, the project falls back to AKShare where available.",
                  })}
                </span>
                <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={clearTushareToken}
                    onChange={(event) => {
                      setClearTushareToken(event.target.checked);
                      if (event.target.checked) setTushareToken("");
                    }}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  {t("settings.clearTushareToken")}
                </label>
              </div>
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.gildataToken")}</span>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <PasswordInput
                  value={gildataToken}
                  onChange={(event) => setGildataToken(event.target.value)}
                  className={`${fieldClass} ps-9`}
                  placeholder={gildataStatus}
                  autoComplete="current-password"
                  disabled={clearGildataToken}
                />
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <span className={hintClass}>
                  {t("settings.gildataTokenDesc", {
                    defaultValue: "Optional Gildata data credentials.",
                  })}
                </span>
                <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={clearGildataToken}
                    onChange={(event) => {
                      setClearGildataToken(event.target.checked);
                      if (event.target.checked) setGildataToken("");
                    }}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  {t("settings.clearGildataToken")}
                </label>
              </div>
            </label>

            <label className="grid gap-2">
              <span className={labelClass}>{t("settings.lseApiKey")}</span>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute start-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <PasswordInput
                  value={lseApiKey}
                  onChange={(event) => setLseApiKey(event.target.value)}
                  className={`${fieldClass} ps-9`}
                  placeholder={lseStatus}
                  autoComplete="current-password"
                  disabled={clearLseApiKey}
                />
              </div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <span className={hintClass}>
                  {t("settings.lseApiKeyDesc")}
                  {dataSettings.lse_sdk_installed === false && (
                    <span className="mt-1 block text-warning">{t("settings.lseSdkMissing")}</span>
                  )}
                  <a
                    href="https://www.londonstrategicedge.com"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block text-brand underline underline-offset-2"
                  >
                    londonstrategicedge.com
                  </a>
                </span>
                <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={clearLseApiKey}
                    onChange={(event) => {
                      setClearLseApiKey(event.target.checked);
                      if (event.target.checked) setLseApiKey("");
                    }}
                    className="h-3.5 w-3.5 accent-primary"
                  />
                  {t("settings.clearLseApiKey")}
                </label>
              </div>
            </label>

            <fieldset id="gildata-settings" disabled={dataSaving} className="grid gap-2 rounded-md border p-3">
              <legend className="px-1 text-sm font-medium">{t("gildata.features")}</legend>
              <p className="text-sm text-muted-foreground">{t("gildata.optInHelp")}</p>
              {gildataFeatures.map(feature => <label key={feature} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={features.includes(feature)}
                  onChange={event => setFeatures(event.target.checked
                    ? [...features, feature] : features.filter(item => item !== feature))} />
                {t(`gildata.${feature}`)}
              </label>)}
            </fieldset>
            <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{t("settings.saved")}: </span>
              <span className="break-all font-mono">{dataSettings.env_path}</span>
            </div>

            <button
              type="submit"
              disabled={dataSaving}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70 md:min-h-0"
            >
              {dataSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {dataSaving ? t("settings.saving") : t("settings.saveDataSourceSettings")}
            </button>
          </div>

          <div className="rounded-md border bg-muted/20 p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <span className="text-sm font-medium">{t("settings.baostock")}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${dataSettings.baostock_supported ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}`}>
                {dataSettings.baostock_supported ? t("settings.loaderAvailable") : t("settings.noProjectLoader")}
              </span>
            </div>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>{dataSettings.baostock_message}</p>
              <p>
                {dataSettings.baostock_installed
                  ? t("settings.pythonPackageInstalled")
                  : t("settings.pythonPackageNotInstalled")}
              </p>
            </div>
          </div>
        </div>
      </form>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <SourcePrioritySettings />
        <HistoryStorageSettings />
      </div>
      {partnerSection}
          </section>
          )}

          {activeGroup === "extensions" && (
          <section id="settings-extensions" aria-label={t("settings.groupExtensions", { defaultValue: "Extensions" })} className="scroll-mt-6 space-y-4">
            <ExtensionsSettings />
          </section>
          )}

          {activeGroup === "channels" && (
          <section id="settings-channels" aria-label={t("settings.groupChannels")} className="scroll-mt-6 space-y-4">
            <ChannelSettings />
          </section>
          )}
        </div>
      </div>
    </div>
  );
}
