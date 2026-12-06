import { clearCookieChoice, setCookieChoice } from "@/lib/cookieConsent";
import { useCookieChoice } from "@/hooks/useCookieChoice";

/**
 * The change-your-mind control on the cookie policy page. It mirrors the two
 * choices on the banner and adds a reset that asks again on the next visit.
 */
export function CookieChoiceControls() {
  const choice = useCookieChoice();
  const status =
    choice === "market"
      ? "Market widgets are on for this device."
      : choice === "essential"
        ? "Essential only — market widgets are off."
        : "No choice saved yet — market widgets are on by default.";

  return (
    <div className="rounded-xl border border-landing-line bg-landing-panel/60 p-4">
      <p className="text-[13.5px] text-landing-soft" aria-live="polite">
        {status}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => setCookieChoice("essential")}
          className="landing-btn landing-btn-ghost h-11 px-4 text-[13.5px]"
        >
          Essential only
        </button>
        <button
          type="button"
          onClick={() => setCookieChoice("market")}
          className="landing-btn landing-btn-signal h-11 px-4 text-[13.5px] font-medium"
        >
          Turn market widgets on
        </button>
        <button
          type="button"
          onClick={() => clearCookieChoice()}
          className="inline-flex h-11 items-center px-2 text-[13px] text-landing-faint underline underline-offset-4 hover:text-landing-soft"
        >
          Ask me again
        </button>
      </div>
    </div>
  );
}
