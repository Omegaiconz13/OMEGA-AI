import { useCallback, useEffect, useSyncExternalStore } from "react";
import { publishThemeChange, useThemeDark } from "@/lib/theme-store";

export type ThemePreference = "light" | "dark" | "system";

const STORAGE_KEY = "qa-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const preferenceListeners = new Set<() => void>();

function readPreference(): ThemePreference {
  if (typeof window === "undefined") return "dark";
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === "light" || value === "dark" || value === "system" ? value : "dark";
  } catch {
    return "dark";
  }
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia(DARK_QUERY).matches;
}

export function resolveThemeDark(preference: ThemePreference): boolean {
  return preference === "system" ? systemPrefersDark() : preference === "dark";
}

function applyTheme(preference: ThemePreference): void {
  if (typeof document === "undefined") return;
  const dark = resolveThemeDark(preference);
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.dataset.theme = dark ? "dark" : "light";
  root.style.colorScheme = dark ? "dark" : "light";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#000000" : "#f7f5f2");
  publishThemeChange();
}

function notifyPreferenceListeners(): void {
  preferenceListeners.forEach((listener) => listener());
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Storage may be unavailable in a private frame; the applied theme still changes.
  }
  applyTheme(preference);
  notifyPreferenceListeners();
}

function subscribePreference(listener: () => void): () => void {
  preferenceListeners.add(listener);
  return () => preferenceListeners.delete(listener);
}

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  window.matchMedia(DARK_QUERY).addEventListener("change", () => {
    if (readPreference() !== "system") return;
    applyTheme("system");
    notifyPreferenceListeners();
  });
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    applyTheme(readPreference());
    notifyPreferenceListeners();
  });
}

/**
 * Persisted appearance preference for Settings. The default remains dark so
 * existing installations keep their current look until someone chooses light
 * or follows the operating system.
 */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribePreference, readPreference, () => "dark");
}

/**
 * Applies the stored preference and exposes it to the layout and Settings.
 * `useThemeDark` stays the single reactive source for charts and code viewers.
 */
export function useDarkMode() {
  const theme = useThemePreference();
  const dark = useThemeDark();

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemePreference) => {
    setThemePreference(next);
  }, []);

  const toggle = useCallback(() => {
    setThemePreference(resolveThemeDark(theme) ? "light" : "dark");
  }, [theme]);

  return { dark, theme, setTheme, toggle };
}
