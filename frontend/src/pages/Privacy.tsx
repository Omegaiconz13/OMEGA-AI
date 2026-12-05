import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";

/**
 * Privacy policy. Every statement here is verifiable against the source:
 * the app sets no cookies of its own, runs no analytics or telemetry, and has
 * no account system. The external embeds on the landing page are TradingView
 * widgets loaded with the page.
 */
export function Privacy() {
  return (
    <LegalLayout
      title="Privacy policy"
      intro="Omega AI is a local-first application. It runs on your computer, keeps its data on your computer, and has no server of ours to send anything to."
    >
      <LegalSection id="summary" title="The short version">
        <ul className="list-disc space-y-2 ps-5">
          <li>There is no account. We never ask for your name, email or a password.</li>
          <li>
            The app sets no cookies of its own, and there is no analytics, no advertising pixel and
            no telemetry.
          </li>
          <li>
            The landing page embeds TradingView’s free market widgets; those requests go to
            TradingView under its own policies.
          </li>
          <li>Your prompts, sessions, reports and files stay on your machine.</li>
          <li>
            Otherwise, the only data that leaves your machine is what you send to the model and
            market-data providers you configure yourself, under their own terms and privacy
            policies.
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
          The application stores data locally, in two places. None of it is transmitted to the
          project:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <strong className="text-landing-fg">Browser storage.</strong> Interface preferences such
            as the sidebar state, the navigation groups you have expanded, the theme value and the
            Pixel Office task board. These are held in your browser&apos;s local storage for this
            site only.
          </li>
          <li>
            <strong className="text-landing-fg">Local files.</strong> A directory on your machine
            holds sessions, backtest reports, run artifacts and market data caches, in ordinary
            files and a local database.
          </li>
        </ul>
        <p>
          You can delete this data at any time by clearing this site&apos;s data in your browser and
          removing the application&apos;s data directory. Nothing else holds a copy.
        </p>
      </LegalSection>

      <LegalSection id="third-parties" title="What leaves your device, and when">
        <p>
          Three categories of outbound request exist, and all are triggered by your own use of the
          app rather than by background reporting:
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
            <strong className="text-landing-fg">The landing-page market widgets.</strong> The
            marketing page’s market widgets — a ticker tape, an S&amp;P 500 ETF chart and a
            market overview — are embedded from TradingView as iframes and requested when you open
            the page. TradingView receives your IP address and browser details and may set its
            cookies. The widgets are not connected to your prompts, sessions or files.
          </li>
        </ul>
        <p>
          Which providers you use, and therefore which third parties receive data, is otherwise
          entirely your choice. The app does not contact any provider you have not selected, and it
          does not phone home to the project. The TradingView widgets are the one embed that is not
          configured in Settings; they load with the landing page, and the workspace itself
          contacts nothing third-party beyond the providers you configure.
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
          Data at rest is protected by your own operating system account and disk encryption. Data
          in transit to a provider is protected by that provider&apos;s transport security. Keep
          API keys in the app&apos;s settings rather than in shared files, and treat any exported
          report as you would any other document on your machine.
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
