import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";

/**
 * Privacy policy. Every statement here is verifiable against the source:
 * the app sets no cookies of its own, runs no analytics or telemetry, has no
 * account system, and only contacts a third party when the user configures a
 * provider or when market widgets are enabled on the landing page.
 */
export function Privacy() {
  return (
    <LegalLayout
      title="Privacy policy"
      intro="Omega AI is a local-first application. It runs on your computer, keeps its own data on your computer, and has no server of ours to send it to. The only exceptions are the providers you configure, the brokers you connect, and the landing-page market widgets you can turn off at any time."
    >
      <LegalSection id="summary" title="The short version">
        <ul className="list-disc space-y-2 ps-5">
          <li>There is no account. We never ask for your name, email or a password.</li>
          <li>
            The app sets no cookies of its own, and there is no analytics, advertising pixel or
            telemetry.
          </li>
          <li>
            Your sessions, reports and files stay on your machine. A prompt or attachment leaves it
            only when you send it to the model provider you configured.
          </li>
          <li>
            The landing page loads TradingView market widgets by default. Choosing essential-only
            removes those iframes and stops requests to TradingView; the controls stay available
            on the cookie policy page.
          </li>
          <li>
            Market-data requests go only to the sources you selected, and broker requests only to a
            broker you connected. Which third parties receive data is otherwise your choice.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="controller" title="Who is responsible">
        <p>
          This software is an open-source project distributed under the MIT licence. It is not a
          hosted service and there is no operator-side database of users to be a controller of. If
          you run a modified or hosted version of this software for other people, you become
          responsible for that deployment and for any privacy notice it needs.
        </p>
      </LegalSection>

      <LegalSection id="device" title="What is stored on your device">
        <p>
          The application stores data locally in two places. None of it is transmitted to the
          project:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <strong className="text-landing-fg">Browser storage.</strong> Interface preferences
            such as the sidebar state, expanded navigation groups, theme, language and the
            essential-only / market-widgets choice are held in local storage for this site. If you
            use the app from another machine and enter an API access key, that key is kept in this
            browser&apos;s local storage so it can authenticate your requests. Session analysis
            state is held in session storage and clears when the tab closes.
          </li>
          <li>
            <strong className="text-landing-fg">Local files.</strong> A directory on your machine
            holds sessions, backtest reports, run artifacts, market-data caches and provider
            configuration, in ordinary files and a local database. API keys you enter in Settings
            are written to that local configuration by the backend; they are not sent to this
            project.
          </li>
        </ul>
        <p>
          You can delete this data at any time by clearing this site&apos;s data in your browser and
          removing the application&apos;s data directory. The project holds no copy; any backups
          you make are yours to manage.
        </p>
      </LegalSection>

      <LegalSection id="third-parties" title="What leaves your device, and when">
        <p>
          Outbound requests exist only when you trigger them; there is no background reporting:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <strong className="text-landing-fg">Model providers.</strong> When you send a prompt,
            the text of that prompt and any file you attach are sent to the model provider
            configured in Settings — for example an API provider, a local model server, or a
            command-line tool you have already signed in to. That provider processes the request
            under its own terms.
          </li>
          <li>
            <strong className="text-landing-fg">Market data providers.</strong> When you load a
            chart, run a backtest, or refresh a quote, symbol and date-range requests go to the data
            sources configured in Settings. Many work without a key; some require one you supply.
          </li>
          <li>
            <strong className="text-landing-fg">Brokers.</strong> If you connect a broker, account,
            position, quote and order data goes to that broker so it can answer and execute what
            you authorized. Your credentials and funds stay with the broker; this project does not
            receive them.
          </li>
          <li>
            <strong className="text-landing-fg">The landing-page market widgets.</strong> The
            landing page offers a ticker tape, an S&amp;P 500 ETF chart and a market overview from
            TradingView. They are iframes, and they load by default. While they are enabled,
            TradingView receives your IP address and browser details and may set its own cookies.
            The widgets are not connected to your prompts, sessions or files. If you choose
            “Essential only”, the iframes are removed and no TradingView request is made.
          </li>
        </ul>
        <p>
          The app does not contact any provider or broker you have not selected, and it does not
          phone home to the project. The TradingView widgets are the one embed that is not
          configured in Settings; they are on by default and controlled by your cookie choice.
        </p>
      </LegalSection>

      <LegalSection id="not-done" title="What we do not do">
        <ul className="list-disc space-y-2 ps-5">
          <li>We do not sell, rent or share personal data. We hold none.</li>
          <li>We do not run analytics, session recording, heatmaps or A/B tests.</li>
          <li>We do not set advertising or cross-site tracking cookies ourselves.</li>
          <li>We do not build profiles of you or track you across other sites.</li>
        </ul>
      </LegalSection>

      <LegalSection id="rights" title="Your rights">
        <p>
          Privacy laws such as the GDPR and the CCPA give individuals rights to access, correct,
          export and delete their personal data. Because this project holds no personal data about
          you, there is nothing for us to disclose, correct or erase on our side. The data described
          above is in your possession and under your control, and you can inspect or delete it
          directly.
        </p>
        <p>
          If a third-party provider has received a request from you, exercise your rights with that
          provider directly — it is the controller for what it received.
        </p>
      </LegalSection>

      <LegalSection id="security" title="Security">
        <p>
          Data at rest relies on your own operating system account; enable full-disk encryption on
          the machine that holds the workspace. Data in transit to a provider is protected by that
          provider&apos;s transport security. Keep API keys in the app&apos;s settings rather than in
          shared files, and treat any exported report as you would any other document on your
          machine.
        </p>
        <p>
          If you enable remote access, serve the app over HTTPS and use a strong{" "}
          <code>API_AUTH_KEY</code>. The browser keeps that key in local storage so it can
          authenticate requests; anyone with access to this browser profile could read it. Clear it
          in Settings when you no longer need remote access.
        </p>
      </LegalSection>

      <LegalSection id="children" title="Children">
        <p>
          This software is a professional research tool and is not directed at children. It is not
          intended for use by anyone under 16.
        </p>
      </LegalSection>

      <LegalSection id="changes" title="Changes to this policy">
        <p>
          If the software&apos;s data behaviour changes — for example if a feature is added that
          contacts a new service by default — this page will be updated and the effective date
          above will change. The revision history for this page is public in the project&apos;s
          repository.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="Contact">
        <p>
          Questions about this policy can be raised in the project&apos;s public issue tracker,
          which is the only support channel the project operates today.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
