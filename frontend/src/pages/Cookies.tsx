import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";
import { CookieChoiceControls } from "@/components/legal/CookieChoiceControls";

/**
 * Cookie policy. The app sets no cookies of its own; the landing page embeds
 * TradingView's free market widgets as iframes, and those are on by default.
 * This page is also the place to switch to essential-only or back.
 */
export function Cookies() {
  return (
    <LegalLayout
      title="Cookie policy"
      intro="Omega sets no cookies of its own. The landing page embeds TradingView market widgets by default; while they are enabled, TradingView may set its own cookies. Use the controls below to switch to essential-only."
    >
      <LegalSection id="no-cookies" title="The app sets no cookies of its own">
        <p>
          Omega&apos;s own code sets no cookies. Not for analytics, not for advertising, not for
          anything. It also loads no analytics library, no advertising pixel, no session recorder,
          no social embed and no third-party font or script. The only optional third-party request
          on this public site is the market widgets described below, and it is on by default.
        </p>
        <p>
          Your browser&apos;s cookie store can therefore receive TradingView cookies while market
          widgets are enabled. Choose essential-only below to remove the iframes and keep this
          site&apos;s third-party cookie store empty. You can confirm the state in your browser&apos;s
          developer tools.
        </p>
      </LegalSection>

      <LegalSection id="cookie-settings" title="Your choice">
        <p>
          Market widgets are on unless this browser has saved an essential-only choice. The choice
          below is stored in this browser so the market section can respect it on your next visit.
          It is not sent to us. You can change it at any time.
        </p>
        <CookieChoiceControls />
      </LegalSection>

      <LegalSection id="tradingview" title="The one optional third-party service">
        <p>
          TradingView supplies a ticker tape, a real, interactive S&amp;P 500 ETF chart and a market
          overview — free widgets, embedded as iframes, not screenshots. They load by default on
          the landing page.
        </p>
        <p>
          When market widgets are enabled, your browser requests the widgets from TradingView.
          TradingView may then set cookies or browser storage and receives your IP address, browser
          and device details, and the page URL. It does not receive your prompts, sessions, reports
          or files.
        </p>
        <p>
          TradingView&apos;s privacy and cookie policies apply to that request. Read them at{" "}
          <a
            href="https://www.tradingview.com/policies/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-landing-fg underline underline-offset-4 hover:text-white"
          >
            tradingview.com/policies
          </a>
          . If you choose essential-only, no request goes to TradingView and the iframes are
          removed. To avoid the embed entirely, open the workspace routes directly — for example
          /agent or /agent/charts; the landing page is the only public page that offers it.
        </p>
      </LegalSection>

      <LegalSection id="why-banner" title="How the market-widget choice works">
        <p>
          Consent rules exist to give people control before a site stores or reads information on
          their device for non-essential purposes — analytics, advertising, personalisation and
          third-party embeds that can set cookies. In the EU and the UK that comes from the
          ePrivacy Directive and the GDPR; similar rules exist in other jurisdictions.
        </p>
        <p>
          This build keeps the TradingView widgets on by default and exposes a one-click
          essential-only choice in the banner and on this page. The app itself stores only what is
          strictly necessary to provide the interface you asked for — it remembers that you
          collapsed a sidebar, chose a language, or answered the cookie question. The
          TradingView widgets are different: they are a third-party request that can store cookies.
          Choosing essential-only removes the iframes; choosing market widgets keeps them on.
        </p>
        <p>
          If you run this software for other people, review whether your deployment needs prior
          opt-in before publishing; the default is a product choice, not a claim that every
          jurisdiction treats it the same way.
        </p>
        <p>
          If a future version adds analytics or advertising, this page and the cookie controls will
          be updated at the same time, before that feature ships.
        </p>
      </LegalSection>

      <LegalSection id="local-storage" title="What is stored in your browser instead">
        <p>
          The application uses browser storage — not cookies — for interface preferences. Browser
          storage is never transmitted to a server automatically; it is read by this site&apos;s
          own code on this device, and nothing else.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[14px]">
            <caption className="sr-only">Browser storage used by the application</caption>
            <thead>
              <tr className="border-b border-landing-line text-start">
                <th
                  scope="col"
                  className="py-2 pe-4 text-start font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-landing-faint"
                >
                  What
                </th>
                <th
                  scope="col"
                  className="py-2 pe-4 text-start font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-landing-faint"
                >
                  Purpose
                </th>
                <th
                  scope="col"
                  className="py-2 text-start font-mono text-[10px] font-normal uppercase tracking-[0.14em] text-landing-faint"
                >
                  Type
                </th>
              </tr>
            </thead>
            <tbody className="text-landing-muted">
              <tr className="border-b border-landing-line/60">
                <td className="py-2.5 pe-4">Cookie choice</td>
                <td className="py-2.5 pe-4">Remembers whether market widgets are allowed.</td>
                <td className="py-2.5">Strictly necessary</td>
              </tr>
              <tr className="border-b border-landing-line/60">
                <td className="py-2.5 pe-4">Sidebar state</td>
                <td className="py-2.5 pe-4">Remembers whether the navigation rail is pinned open.</td>
                <td className="py-2.5">Strictly necessary</td>
              </tr>
              <tr className="border-b border-landing-line/60">
                <td className="py-2.5 pe-4">Navigation groups</td>
                <td className="py-2.5 pe-4">Remembers which sections of the sidebar you expanded.</td>
                <td className="py-2.5">Strictly necessary</td>
              </tr>
              <tr className="border-b border-landing-line/60">
                <td className="py-2.5 pe-4">Theme and language</td>
                <td className="py-2.5 pe-4">Keeps the interface on your chosen theme and locale.</td>
                <td className="py-2.5">Strictly necessary</td>
              </tr>
              <tr className="border-b border-landing-line/60">
                <td className="py-2.5 pe-4">API access key</td>
                <td className="py-2.5 pe-4">
                  Only if you enable remote access; authenticates requests from this browser.
                </td>
                <td className="py-2.5">Strictly necessary</td>
              </tr>
              <tr>
                <td className="py-2.5 pe-4">Page analysis state</td>
                <td className="py-2.5 pe-4">Held in session storage and cleared when the tab closes.</td>
                <td className="py-2.5">Strictly necessary</td>
              </tr>
            </tbody>
          </table>
        </div>
      </LegalSection>

      <LegalSection id="clearing" title="How to clear it">
        <p>
          Clear the site&apos;s data in your browser&apos;s settings — “Cookies and site data” in
          Chrome, “Manage website data” in Safari, “Manage data” in Firefox — and the preferences
          above are removed. The app will fall back to its defaults the next time you open it.
          Sessions, reports and other files are not affected by that and are deleted through the
          application or from its data directory.
        </p>
      </LegalSection>

      <LegalSection id="more" title="Where to read more">
        <p>
          How data is handled overall is set out in the privacy policy, and the terms of service
          cover use of the software. Both are linked in the footer of every page.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
