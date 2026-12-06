import { Check, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useDarkMode, type ThemePreference } from "@/hooks/useDarkMode";

const OPTIONS: {
  value: ThemePreference;
  icon: typeof Sun;
  labelKey: string;
  hintKey: string;
  fallbackLabel: string;
  fallbackHint: string;
}[] = [
  {
    value: "light",
    icon: Sun,
    labelKey: "settings.themeLight",
    hintKey: "settings.themeLightHint",
    fallbackLabel: "Light",
    fallbackHint: "Warm paper surfaces with the same red actions.",
  },
  {
    value: "dark",
    icon: Moon,
    labelKey: "settings.themeDark",
    hintKey: "settings.themeDarkHint",
    fallbackLabel: "Dark",
    fallbackHint: "The pitch-black night desk.",
  },
  {
    value: "system",
    icon: Monitor,
    labelKey: "settings.themeSystem",
    hintKey: "settings.themeSystemHint",
    fallbackLabel: "System",
    fallbackHint: "Follow this computer's appearance setting.",
  },
];

export function AppearanceSettings() {
  const { t } = useTranslation();
  const { theme, setTheme } = useDarkMode();

  return (
    <section className="rounded-lg border bg-card p-5 shadow-sm">
      <div className="mb-4 space-y-1">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">
            {t("settings.appearance", { defaultValue: "Appearance" })}
          </h2>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {t("settings.appearanceDesc", {
            defaultValue: "Choose how the workspace looks. The landing page keeps its own dark identity.",
          })}
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label={t("settings.appearance", { defaultValue: "Appearance" })}
        className="grid gap-2 sm:grid-cols-3"
      >
        {OPTIONS.map(({ value, icon: Icon, labelKey, hintKey, fallbackLabel, fallbackHint }) => {
          const selected = theme === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setTheme(value)}
              className={cn(
                "relative flex min-h-24 flex-col items-start gap-2 rounded-lg border p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                selected
                  ? "border-primary/60 bg-primary/5"
                  : "border-border/70 hover:border-border hover:bg-muted/40",
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-md border border-border/60",
                  selected ? "bg-primary/10 text-primary" : "bg-muted/40 text-muted-foreground",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="text-sm font-medium">{t(labelKey, { defaultValue: fallbackLabel })}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">
                {t(hintKey, { defaultValue: fallbackHint })}
              </span>
              {selected && (
                <Check className="absolute end-3 top-3 h-4 w-4 text-primary" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-xs text-muted-foreground">
        {t("settings.themeSaved", { defaultValue: "Saved in this browser and applied immediately." })}
      </p>
    </section>
  );
}
