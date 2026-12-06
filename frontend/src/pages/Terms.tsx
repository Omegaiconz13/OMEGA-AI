import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";
import { SITE } from "@/lib/site";

/**
 * Terms of service. The load-bearing clauses for this kind of software are the
 * research disclaimer, the warranty disclaimer and the liability limit; the
 * rest states the licence, acceptable use and where responsibility sits for
 * data and provider terms.
 */
export function Terms() {
  return (
    <LegalLayout
      title="Terms of service"
      intro="These terms cover your use of the Omega AI application. By installing or using it, you agree to them. If you do not agree, do not use the software."
    >
      <LegalSection id="research-only" title="Research software, not financial advice">
        <p>
          Omega AI is a research and backtesting tool. It is not a broker, a dealer, an investment
          adviser or a portfolio manager, and nothing it produces is investment, legal, tax or
          accounting advice.
        </p>
        <p>
          Backtest results are simulations on historical data. They are not predictions, they are
          not a promise of future performance, and they routinely fail to reproduce live results
          because of data quality, survivorship bias, look-ahead in a strategy, transaction costs,
          liquidity, slippage and market regime change. You are solely responsible for any decision
          you make, for verifying every number before you rely on it, and for complying with the
          rules that apply to your own trading.
        </p>
        <p>
          The application can place paper orders. On supported brokers it can also place live
          orders inside a mandate you set and can halt. It is not a broker: your funds stay with
          the broker, and nothing reaches one until you connect it and authorize that mandate.
          You remain responsible for every order and for supervising the account.
        </p>
      </LegalSection>

      <LegalSection id="licence" title="Licence and your rights">
        <p>
          The software is released under the {SITE.license} licence, and the full text ships with
          the source. You may use, copy, modify and redistribute it on those terms. The licence is
          what grants you rights — these terms do not take any of them away.
        </p>
        <p>
          &ldquo;Omega AI&rdquo; and the project name identify this open-source project. The licence
          does not grant permission to imply that a modified version is the official one.
        </p>
      </LegalSection>

      <LegalSection id="warranty" title="No warranty">
        <p>
          The software is provided &ldquo;as is&rdquo;, without warranty of any kind, express or
          implied, including the warranties of merchantability, fitness for a particular purpose,
          accuracy and non-infringement. Market data may be delayed, incomplete, mislabelled or
          wrong. Calculations may contain defects. You accept that you use the output at your own
          risk.
        </p>
      </LegalSection>

      <LegalSection id="liability" title="Limitation of liability">
        <p>
          To the maximum extent permitted by law, the contributors are not liable for any indirect,
          incidental, special, consequential or punitive damages, or for any loss of profits,
          revenue, data, goodwill or trading capital, arising from your use of or inability to use
          the software. Where liability cannot be excluded, it is limited to the amount you paid for
          the software, which is nothing.
        </p>
        <p>
          Nothing in these terms limits liability that cannot lawfully be limited, including for
          fraud or for death or personal injury caused by negligence.
        </p>
      </LegalSection>

      <LegalSection id="your-responsibilities" title="Your responsibilities">
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <strong className="text-landing-fg">Credentials.</strong> You are responsible for the
            API keys, accounts and logins you configure, for keeping them secret, and for the
            charges they incur.
          </li>
          <li>
            <strong className="text-landing-fg">Provider terms.</strong> Market data and model
            providers have their own licences — exchange data in particular is usually licensed to
            you personally and restricted from redistribution. Your use must comply with each
            provider&apos;s terms, and you are responsible for obtaining any licence you need.
          </li>
          <li>
            <strong className="text-landing-fg">Lawful use.</strong> Do not use the software to
            break the law, to infringe anyone&apos;s rights, to manipulate a market, or to process
            data you have no right to process.
          </li>
          <li>
            <strong className="text-landing-fg">Your own deployments.</strong> If you host this for
            others, you are the operator for that deployment: you supply the privacy notice, the
            cookie position, the security and the support.
          </li>
        </ul>
      </LegalSection>

      <LegalSection id="third-parties" title="Third-party services and components">
        <p>
          The application connects to services you choose, and bundles third-party open-source
          components with their own licences — for example charting components and the Pine Script
          interpreter used by the chart workspace. Those components remain under their own licences,
          and the notices that ship with them apply. Some are copyleft, which can matter if you
          redistribute a modified build; check the notices before you distribute one.
        </p>
      </LegalSection>

      <LegalSection id="availability" title="Availability and changes">
        <p>
          The software is developed in the open and changes without notice. Features may be added,
          changed or removed, and no level of support or availability is promised. These terms may
          be updated; the effective date above will change when they are, and continued use after a
          change means you accept the updated terms.
        </p>
      </LegalSection>

      <LegalSection id="governing-law" title="Governing law">
        <p>
          No single jurisdiction governs this project: it is a distributed open-source work with
          contributors in more than one country, and it is not sold. Nothing here chooses a forum or
          removes a mandatory consumer protection you have where you live. If you need a contract
          with a named counterparty and a chosen jurisdiction — for example for a business
          deployment — this document is not that contract, and you should have one drafted.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="Contact">
        <p>
          Questions about these terms can be raised in the project&apos;s public issue tracker.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
