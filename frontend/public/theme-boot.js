// Apply the saved appearance before first paint. Dark remains the default for
// existing installations; light and system are explicit choices from Settings.
(() => {
  const root = document.documentElement;
  let preference = "dark";
  try {
    const saved = localStorage.getItem("qa-theme");
    if (saved === "light" || saved === "dark" || saved === "system") preference = saved;
  } catch {
    // Storage can be unavailable in a private frame; keep the dark default.
  }
  const systemDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = preference === "light" ? false : preference === "system" ? systemDark : true;
  root.classList.toggle("dark", dark);
  root.dataset.theme = dark ? "dark" : "light";
  root.style.colorScheme = dark ? "dark" : "light";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", dark ? "#000000" : "#f7f5f2");
})();
