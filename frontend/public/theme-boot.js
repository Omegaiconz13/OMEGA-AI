// The app is a fixed pitch-black experience: dark is the only theme. Set it
// before first paint so there is never a light flash.
(() => {
  const root = document.documentElement;
  root.classList.add("dark");
  root.style.colorScheme = "dark";
})();
