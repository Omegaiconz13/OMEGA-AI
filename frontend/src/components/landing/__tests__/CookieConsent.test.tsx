import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { COOKIE_CHOICE_KEY } from "@/lib/cookieConsent";
import { CookieConsent } from "../CookieConsent";

beforeEach(() => {
  window.localStorage.clear();
});

describe("cookie consent", () => {
  it("offers essential-only and keeping market widgets as two choices", () => {
    render(
      <MemoryRouter>
        <CookieConsent />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Market widgets are on by default" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Essential only" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep market widgets" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cookie policy" })).toHaveAttribute("href", "/cookies");
  });

  it("stores essential-only and disappears", () => {
    render(
      <MemoryRouter>
        <CookieConsent />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Essential only" }));
    expect(window.localStorage.getItem(COOKIE_CHOICE_KEY)).toBe("essential");
    expect(screen.queryByTestId("cookie-consent")).toBeNull();
  });

  it("stores the default market choice when kept", () => {
    render(
      <MemoryRouter>
        <CookieConsent />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Keep market widgets" }));
    expect(window.localStorage.getItem(COOKIE_CHOICE_KEY)).toBe("market");
    expect(screen.queryByTestId("cookie-consent")).toBeNull();
  });
});
