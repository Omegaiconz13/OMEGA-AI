import { safeGet, safeRemove, safeSet } from "@/lib/storage";

/**
 * The visitor's answer to the one optional thing on the public site: the
 * TradingView market widgets. The choice itself lives in local storage, not a
 * cookie, because it is strictly necessary to remember the answer.
 *
 * "essential" means no third-party embed is loaded. "market" means the
 * TradingView iframes may load and may set their own cookies.
 */
export const COOKIE_CHOICE_KEY = "omega.cookie-choice.v1";
export const COOKIE_CHOICE_EVENT = "omega:cookie-choice";

export type CookieChoice = "essential" | "market";

export function getCookieChoice(): CookieChoice | null {
  const value = safeGet(COOKIE_CHOICE_KEY);
  return value === "essential" || value === "market" ? value : null;
}

export function setCookieChoice(choice: CookieChoice): void {
  safeSet(COOKIE_CHOICE_KEY, choice);
  notifyCookieChoiceChanged();
}

export function clearCookieChoice(): void {
  safeRemove(COOKIE_CHOICE_KEY);
  notifyCookieChoiceChanged();
}

function notifyCookieChoiceChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(COOKIE_CHOICE_EVENT));
}

/** Subscribe to changes from this tab and from other tabs. */
export function subscribeToCookieChoice(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === COOKIE_CHOICE_KEY || event.key === null) onChange();
  };
  window.addEventListener(COOKIE_CHOICE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(COOKIE_CHOICE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
