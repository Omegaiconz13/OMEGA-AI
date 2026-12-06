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
      intro="Omega AI is a web application. It keeps workspace data in the deployment you use and browser preferences in your browser. It does not require an account, and it contacts only the providers you configure, the brokers you connect, and the landing-page market widgets you can turn off at any time."
    >
      <LegalSection id="summary" title="The short version">
        <ul className="list-disc space-y-2 ps-5">
          <li>There is no account. We never ask for your name, email or a password.</li>
          <li>
            The app sets no cookies of its own, and there is no analytics, advertising pixel or
            telemetry.
          </li>
          <li>
            Your sessions, reports and files are stored by the deployment you use. A prompt or
            attachment is sent only to the model provider you configured, and only when you send it.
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
          This software is an open-source project distributed under the MIT licence. The deployment
          you use is operated by the person or team hosting it; the project itself does not maintain
          a central account database. If you run a modified or hosted version of this software for
          other people, you are responsible for that deployment and for any privacy notice it needs.
        </p>
      </LegalSection>

      <LegalSection id="device" title="What is stored in your browser and workspace">
        <p>
          The application stores data in two places. The project does not receive it except as
          described below:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <strong className="text-landing-fg">Browser storage.</strong> Interface preferences
            such as the sidebar state, expanded navigation groups, theme, language and the
            essential-only / market-widgets choice are held in browser storage for this site. If
            you enter an API access key, that key is kept in this browser&apos;s storage so it can
            authenticate your requests. Session analysis state is held in session storage and
            clears when the tab closes.
          </li>
          <li>
            <strong className="text-landing-fg">Workspace storage.</strong> The deployment you use
            stores sessions, backtest reports, run artifacts, market-data caches and provider
            configuration in its backend. API keys you enter in Settings are stored by that
            deployment; they are not sent to this project.
          </li>
        </ul>
        <p>
          You can delete browser data at any time by clearing this site&apos;s data. Workspace data
          can be removed through the deployment that stores it. The project does not keep a
          separate copy; any backups you make are yours to manage.
        </p>
      </LegalSection>

      <LegalSection id="third-parties" title="What is sent, and when">
        <p>
          Outbound requests exist only when you trigger them; there is no background reporting:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <strong className="text-landing-fg">Model providers.</strong> When you send a prompt,
            the text of that prompt and any file you attach are sent to the model provider
            configured in Settings — for example an API provider or a command-line tool you have
            already signed in to. That provider processes the request under its own terms.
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
          The app does not contact any provider or broker you have not selected, and it makes no
          background requests to the project. The TradingView widgets are the one embed that is not
          configured in Settings; they are on by default and controlled by your cookie choice.
        </p>
      </LegalSection>

      <LegalSection id="not-done" title="What we do not do">
        <ul className="list-disc space-y-2 ps-5">
          <li>We do not sell, rent or share personal data, and the project maintains no central user database.</li>
          <li>We do not run analytics, session recording, heatmaps or A/B tests.</li>
          <li>We do not set advertising or cross-site tracking cookies ourselves.</li>
          <li>We do not build profiles of you or track you across other sites.</li>
        </ul>
      </LegalSection>

      <LegalSection id="rights" title="Your rights">
        <p>
          Privacy laws such as the GDPR and the CCPA give individuals rights to access, correct,
          export and delete their personal data. The project does not maintain a central account
          database; the deployment operator is responsible for workspace data. You can inspect or
          delete the browser data directly, and ask the deployment operator to remove workspace data.
        </p>
        <p>
          If a third-party provider has received a request from you, exercise your rights with that
          provider directly — it is the controller for what it received.
        </p>
      </LegalSection>

      <LegalSection id="security" title="Security">
        <p>
          Data at rest is protected by the deployment&apos;s storage and access controls; enable
          full-disk encryption on the server or storage that holds the workspace. Data in transit to
          a provider is protected by that provider&apos;s transport security. Keep API keys in the
          app&apos;s settings rather than in shared files, and treat any exported report as you would
          any other document.
        </p>
        <p>
          Serve the app over HTTPS and use a strong{" "}
          <code>API_AUTH_KEY</code>. The browser keeps that key in browser storage so it can
          authenticate requests; anyone with access to this browser profile could read it. Clear it
          in Settings when you no longer need access.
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
