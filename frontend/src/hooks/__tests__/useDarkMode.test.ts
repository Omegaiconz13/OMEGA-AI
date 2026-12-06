import { act, renderHook } from "@testing-library/react";
import { useDarkMode } from "../useDarkMode";

function mockSystemDark(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockReturnValue({
    matches,
    media: "(prefers-color-scheme: dark)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  } as unknown as MediaQueryList);
}

describe("useDarkMode", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
    delete document.documentElement.dataset.theme;
    vi.restoreAllMocks();
  });

  it("defaults to dark and applies it on mount", () => {
    const { result } = renderHook(() => useDarkMode());

    expect(result.current.theme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe("dark");
  });

  it("restores a saved light preference before React mounts", () => {
    localStorage.setItem("qa-theme", "light");

    const { result } = renderHook(() => useDarkMode());

    expect(result.current.theme).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("persists an explicit light choice and applies it immediately", () => {
    const { result } = renderHook(() => useDarkMode());

    act(() => result.current.setTheme("light"));

    expect(result.current.theme).toBe("light");
    expect(localStorage.getItem("qa-theme")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("follows the operating system when system is selected", () => {
    mockSystemDark(false);
    const { result } = renderHook(() => useDarkMode());

    act(() => result.current.setTheme("system"));

    expect(result.current.theme).toBe("system");
    expect(localStorage.getItem("qa-theme")).toBe("system");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("toggles to the opposite explicit theme and persists it", () => {
    const { result } = renderHook(() => useDarkMode());

    act(() => result.current.toggle());

    expect(localStorage.getItem("qa-theme")).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
