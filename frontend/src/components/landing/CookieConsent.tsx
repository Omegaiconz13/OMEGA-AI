import { Cookie } from "lucide-react";
import { Link } from "react-router";
import { setCookieChoice } from "@/lib/cookieConsent";
import { useCookieChoice } from "@/hooks/useCookieChoice";

/**
 * A slim consent bar, not a dialog. It sits against the bottom edge of the
 * viewport so the hero, its copy and the primary action stay uncovered. Market
 * widgets are on by default, so this is an opt-out notice as much as a choice:
 * essential-only removes the TradingView iframes immediately. The cookie policy
 * page keeps the same two controls available later.
 */
export function CookieConsent() {
  const choice = useCookieChoice();
  if (choice !== null) return null;

  return (
    <section
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-body"
      className="fixed inset-x-0 bottom-0 z-[70] border-t border-landing-line-strong bg-landing-panel"
      data-testid="cookie-consent"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-6 sm:px-8">
        <div className="flex min-w-0 flex-1 items-start gap-2.5 text-[13px] leading-snug text-landing-muted">
          <Cookie className="mt-0.5 h-4 w-4 shrink-0 text-landing-leaf-text" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id="cookie-consent-title" className="text-[13px] font-medium leading-snug text-landing-fg">
              Market widgets are on by default
            </h2>
            <p id="cookie-consent-body">
              Omega sets no tracking cookies. TradingView may set its own.{" "}
              <Link to="/cookies" className="text-landing-soft underline underline-offset-2 hover:text-landing-fg">
                Cookie policy
              </Link>
              <span className="max-sm:hidden">, and the choice is stored on this device.</span>
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => setCookieChoice("essential")}
            className="landing-btn landing-btn-ghost h-10 flex-1 px-4 text-[13px] sm:flex-none"
          >
            Essential only
          </button>
          <button
            type="button"
            onClick={() => setCookieChoice("market")}
            className="landing-btn landing-btn-brand h-10 flex-1 px-4 text-[13px] font-medium sm:flex-none"
          >
            Keep market widgets
          </button>
        </div>
      </div>
    </section>
  );
}
