import { useSyncExternalStore } from "react";
import {
  getCookieChoice,
  subscribeToCookieChoice,
  type CookieChoice,
} from "@/lib/cookieConsent";

/**
 * Read the visitor's cookie choice without duplicating it into component
 * state. The cookie-consent event keeps every mounted widget gate in sync.
 */
export function useCookieChoice(): CookieChoice | null {
  return useSyncExternalStore(subscribeToCookieChoice, getCookieChoice, () => null);
}
