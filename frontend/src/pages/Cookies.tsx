import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";

/**
 * Cookie policy. The app sets no cookies of its own; the landing page embeds
 * TradingView's free market widgets as iframes, and those load with the page.
 * This page says that plainly instead of hiding the exception behind
 * boilerplate.
 */
export function Cookies() {
  return (
    <LegalLayout
      title="Cookie policy"
      intro="Omega sets no cookies of its own. The landing page embeds TradingView’s free market widgets as iframes; those requests go to TradingView and may involve its own cookies."
    >
      <LegalSection id="no-cookies" title="The app sets no cookies of its own">
        <p>
          Omega’s own code sets no cookies. Not for analytics, not for advertising, not for
          anything. It also loads no analytics library, no advertising pixel, no session
          recorder, no social embed and no third-party font or script by default. The one
          exception is the market data described below: it is embedded from TradingView and
          requested when you open the page.
        </p>
        <p>
          Your browser’s cookie store stays empty while you use the app itself. You can confirm
          that in your browser’s developer tools.
        </p>
      </LegalSection>

      <LegalSection id="tradingview" title="The one third-party service">
        <p>
          TradingView is the only third-party service the landing page can contact. It serves a
          ticker tape, a real, interactive S&amp;P 500 ETF chart and a market overview — free
          widgets, embedded as iframes, not screenshots. They load when you open the page.
        </p>
        <p>
          When you open the landing page, your browser requests the widgets from TradingView.
          TradingView may then set cookies or local storage and receives your IP address, browser
          and device details, and the page URL. It does not receive your prompts, sessions,
          reports or files.
        </p>
        <p>
          TradingView’s privacy and cookie policies apply to that request. Read them at
          {" "}
          <a
            href="https://www.tradingview.com/policies/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-landing-fg underline underline-offset-4 hover:text-white"
          >
            tradingview.com/policies
          </a>
          . To avoid the requests entirely, open the workspace routes directly — for example
          /agent or /charts; the landing page is the only page that embeds them.
        </p>
      </LegalSection>

      <LegalSection id="why-no-banner" title="Why there is no consent banner">
        <p>
          Consent banners exist to obtain permission before a site stores or reads information on
          your device for non-essential purposes — analytics, advertising, personalisation. In the
          EU and the UK that comes from the ePrivacy Directive and the GDPR; similar rules exist in
          other jurisdictions.
        </p>
        <p>
          The app itself stores only what is strictly necessary to provide the interface you
          asked for — it remembers that you collapsed a sidebar or opened a menu — and strictly
          necessary storage is exempt from the consent requirement. There is no analytics, no
          advertising pixel and no session recorder waiting to be switched off. The TradingView
          widgets described above are content embeds, not tracking: what they store on their own
          domain is governed by TradingView’s policies. If you deploy this software and need
          stricter behavior for your jurisdiction, gate the market section behind a click before
          you ship.
        </p>
        <p>
          If a future version adds analytics or advertising, this page and a consent flow will be
          added at the same time, before that feature ships.
        </p>
      </LegalSection>

      <LegalSection id="local-storage" title="What is stored locally instead">
        <p>
          The application uses your browser’s local storage — not cookies — for interface
          preferences. Local storage is never transmitted to a server automatically; it is read by
          this site’s own code on this device, and nothing else.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[14px]">
            <caption className="sr-only">Local storage used by the application</caption>
            <thead>
              <tr className="border-b border-landing-line text-start">
                <th scope="col" className="py-2 pe-4 text-start font-medium text-landing-fg">What</th>
                <th scope="col" className="py-2 pe-4 text-start font-medium text-landing-fg">Purpose</th>
                <th scope="col" className="py-2 text-start font-medium text-landing-fg">Type</th>
              </tr>
            </thead>
            <tbody className="text-landing-muted">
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
                <td className="py-2.5 pe-4">Theme value</td>
                <td className="py-2.5 pe-4">Keeps the interface on the dark theme without a flash on load.</td>
                <td className="py-2.5">Strictly necessary</td>
              </tr>
              <tr className="border-b border-landing-line/60">
                <td className="py-2.5 pe-4">Pixel Office board</td>
                <td className="py-2.5 pe-4">Keeps the task board you set up in that view.</td>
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
          Clear the site’s data in your browser’s settings — “Cookies and site data” in Chrome,
          “Manage website data” in Safari, “Manage data” in Firefox — and the preferences above are
          removed. The app will fall back to its defaults the next time you open it. Sessions,
          reports and other files are not affected by that and are deleted through the application
          or from its data directory.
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
