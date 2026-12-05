import { renderHook } from "@testing-library/react";
import { useDarkMode } from "../useDarkMode";

// The app is a fixed pitch-black experience: dark is the only theme. The old
// preference-following behavior (system preference, stored toggle) is gone,
// so these tests pin the forced contract instead.
describe("useDarkMode", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
  });

  it("is always dark, whatever the system or stored preference says", () => {
    localStorage.setItem("qa-theme", "light");
    vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: false,
      media: "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    } as unknown as MediaQueryList);

    const { result } = renderHook(() => useDarkMode());

    expect(result.current.dark).toBe(true);
    expect(localStorage.getItem("qa-theme")).toBe("light");
  });

  it("keeps the root class and color scheme pinned to dark", () => {
    renderHook(() => useDarkMode());

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("does not write a preference when toggled", () => {
    const { result } = renderHook(() => useDarkMode());
    localStorage.clear();

    result.current.toggle();

    expect(localStorage.getItem("qa-theme")).toBeNull();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
