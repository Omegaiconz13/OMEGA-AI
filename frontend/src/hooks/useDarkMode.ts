import { useCallback, useEffect, useState } from "react";
import { publishThemeChange } from "@/lib/theme-store";

// The app ships as a fixed pitch-black experience: dark is the only theme.
// The hook keeps its shape (dark + toggle) so callers keep compiling and
// theme subscribers still fire once on mount, but there is nothing to
// switch — the stored preference and the system preference are ignored.
export function useDarkMode() {
  const [dark] = useState(true);

  useEffect(() => {
    document.documentElement.classList.add("dark");
    document.documentElement.style.colorScheme = "dark";
    publishThemeChange();
  }, []);

  const toggle = useCallback(() => {
    // Intentionally inert: the black theme is the app's only theme.
  }, []);

  return { dark, toggle };
}
