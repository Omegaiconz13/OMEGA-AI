import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";
import { SITE } from "@/lib/site";

/**
 * Refund policy. There is no payment flow, no price and no subscription in
 * this project, so there is nothing a refund could apply to. The page says
 * that directly rather than publishing a refund process for a sale that never
 * happens, and records what will change if one is introduced.
 */
export function Refunds() {
  return (
    <LegalLayout
      title="Refund policy"
      intro="Omega AI is free, open-source software. No payment is taken anywhere in the product, so there is no purchase price to refund."
    >
      <LegalSection id="nothing-to-refund" title="No payments are collected">
        <p>
          The application is distributed under the {SITE.license} licence at no charge. It has no
          checkout, no subscription, no licence key, no seat fee and no in-app purchase. You are
          never asked for a card, and no money changes hands with the project.
        </p>
        <p>
          Because there is no payment, there is no refund process: a refund is the return of money
          that was paid, and none was.
        </p>
      </LegalSection>

      <LegalSection id="costs-you-may-incur" title="Costs that are not ours to refund">
        <p>
          You may incur costs that never reach this project, and those are handled by the companies
          you bought them from:
        </p>
        <ul className="list-disc space-y-2 ps-5">
          <li>
            <strong className="text-landing-fg">Model provider charges.</strong> Requests made
            through a provider you configured are billed by that provider under your own account
            with it.
          </li>
          <li>
            <strong className="text-landing-fg">Market data subscriptions.</strong> Any paid data
            feed or exchange licence you add is a contract between you and that vendor.
          </li>
          <li>
            <strong className="text-landing-fg">Your own infrastructure.</strong> Hardware, hosting
            or electricity costs are yours.
          </li>
        </ul>
        <p>
          Refunds, billing disputes and cancellations for those belong with the relevant provider,
          not with this project.
        </p>
      </LegalSection>

      <LegalSection id="if-that-changes" title="If a paid offering is introduced">
        <p>
          Should the project ever offer something paid — hosted infrastructure, a support plan or a
          paid build — a real refund policy will be published before anything is sold, stating the
          refund window, the conditions, how to request one and how long it takes. It will be part
          of the terms at the point of sale, and it will not reduce any cancellation or withdrawal
          right you have as a consumer under the law where you live.
        </p>
      </LegalSection>

      <LegalSection id="consumer-rights" title="Your statutory rights">
        <p>
          Nothing on this page removes a right you have under mandatory consumer law in your
          jurisdiction. Since nothing is sold here, those rights are not engaged by this software —
          but if you obtained it through a reseller or a paid distribution, the seller owes you
          whatever their terms and your local law require.
        </p>
      </LegalSection>

      <LegalSection id="contact" title="Questions">
        <p>
          If you believe you have been charged by this project, raise it in the public issue tracker
          so it can be looked into — with no payment flow in the product, a charge would mean
          something is wrong.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
