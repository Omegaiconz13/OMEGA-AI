// Mark the document dark before first paint. Omega AI ships one appearance:
// the pitch-black night desk. Setting it here (rather than after hydration)
// keeps the first frame from flashing a light canvas.
(() => {
  const root = document.documentElement;
  root.classList.add("dark");
  root.dataset.theme = "dark";
  root.style.colorScheme = "dark";
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) themeColor.setAttribute("content", "#000000");
})();
