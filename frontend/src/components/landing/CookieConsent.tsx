import { Cookie } from "lucide-react";
import { Link } from "react-router";
import { setCookieChoice } from "@/lib/cookieConsent";
import { useCookieChoice } from "@/hooks/useCookieChoice";

/**
 * A small consent bar for the only optional third party on the public site.
 *
 * It is deliberately not a modal: the page remains readable and scrollable.
 * Market widgets are on by default, so this is an opt-out notice as much as a
 * choice: essential-only removes the TradingView iframes immediately. The
 * cookie policy page keeps the same two controls available later.
 */
export function CookieConsent() {
  const choice = useCookieChoice();
  if (choice !== null) return null;

  return (
    <section
      aria-labelledby="cookie-consent-title"
      aria-describedby="cookie-consent-body"
      className="fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[70] mx-auto max-h-[calc(100dvh-8rem)] max-w-3xl overflow-y-auto rounded-xl border border-landing-line-strong bg-landing-panel p-4 shadow-[0_18px_60px_rgb(0_0_0/0.55)] sm:inset-x-6 sm:bottom-24 sm:p-5"
      data-testid="cookie-consent"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-landing-line text-landing-leaf-text">
          <Cookie className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="cookie-consent-title" className="text-[15px] font-medium text-landing-fg">
            Market widgets are on by default
          </h2>
          <p id="cookie-consent-body" className="mt-1.5 text-[13px] leading-relaxed text-landing-soft sm:text-[13.5px]">
            Omega sets no tracking cookies. TradingView market widgets load by default and may set
            their own cookies. Choose essential-only to remove the third-party requests. Read the{" "}
            <Link to="/cookies" className="underline underline-offset-4 hover:text-landing-fg">
              cookie policy
            </Link>{" "}
            or{" "}
            <Link to="/privacy" className="underline underline-offset-4 hover:text-landing-fg">
              privacy policy
            </Link>
            .
          </p>
          <div className="mt-3 flex flex-row gap-2 sm:mt-4">
            <button
              type="button"
              onClick={() => setCookieChoice("essential")}
              className="landing-btn landing-btn-ghost h-11 flex-1 px-2 text-[12.5px] sm:px-4 sm:text-[13.5px]"
            >
              Essential only
            </button>
            <button
              type="button"
              onClick={() => setCookieChoice("market")}
              className="landing-btn landing-btn-signal h-11 flex-1 px-2 text-[12.5px] font-medium sm:px-4 sm:text-[13.5px]"
            >
              Keep market widgets
            </button>
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-landing-faint max-sm:hidden">
            You can change this at any time on the cookie policy page. The choice is stored on this
            device, not sent to us.
          </p>
        </div>
      </div>
    </section>
  );
}
