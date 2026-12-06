# Legal and compliance review

**Status:** engineering review, not legal advice. This file records what the
repository actually does, which rules may apply, and what still needs a
qualified lawyer in the operator's jurisdiction. It is deliberately not a
"compliance certificate".

Last reviewed: 5 December 2026.

## Product facts the public pages rely on

- MIT-licensed, self-hosted, local-first software. No account, checkout,
  subscription, seat licence or payment flow.
- No operator-side database, analytics, advertising pixel, session recorder or
  telemetry.
- Browser storage is used for interface preferences and the cookie choice. If
  remote access is enabled, the user-entered API access key is also stored in
  this browser's local storage.
- TradingView market widgets are the only optional public-page third party. They
  are consent-gated; essential-only makes no request to TradingView.
- Model and market-data requests go only to providers the user configures;
  broker requests go only to a broker the user connects.
- The landing page makes no performance, customer-count or ranking claim. The
  old upstream "GitHub #1" claim and the stale source count were removed.
- There are no testimonials, customer logos, press quotes or invented business
  details.
- Images: `hero.webp` and `og.jpg` are project-owned assets created for this
  repository. Unused stock-style images were removed. No Netflix logo, wordmark
  or artwork is used; red is only a palette accent.
- The application can place paper orders and, on supported brokers, live orders
  inside a user-set mandate. It is not a broker and does not hold funds; the
  terms and landing copy must keep that distinction explicit.

## Jurisdiction and rule flags

### EU / UK

- **ePrivacy / PECR consent:** third-party iframes that can store or read
  information on a device need prior consent unless strictly necessary. The
  TradingView embed is now off by default and has equal accept/reject choices.
  This is the main fix. If a future analytics or advertising tool is added, it
  must be gated the same way before shipping.
- **GDPR:** the project holds no personal data, so it is not a controller for
  the local app. A person or company that hosts the app for others becomes the
  controller for that deployment and needs its own notice, retention rules,
  security measures and request process. A hosted deployment should keep a
  server-side record of consent if it relies on consent for embeds.
- **Consumer rights:** there is no sale, so the Consumer Rights Directive and
  withdrawal rights are not engaged by this repository. If a paid hosted plan is
  introduced, publish the trader identity, address, price, taxes, delivery,
  cancellation and refund terms before checkout.
- **Accessibility (European Accessibility Act):** consumer-facing services in
  scope from 28 June 2025 need accessibility. The public pages target WCAG 2.2
  AA, but no formal audit or accessibility statement exists. A commercial
  deployment should commission one.

### United States

- **CCPA/CPRA:** the thresholds are not met by a free open-source project with no
  consumer data. A hosted commercial deployment that collects personal data may
  cross them and would need a privacy notice, request handling and "Do Not
  Sell/Share" analysis.
- **State privacy laws:** Colorado, Connecticut, Virginia and others have similar
  notice/opt-out rules at scale. The same "no data collected" fact pattern keeps
  the repository out of scope; a hosted operator must reassess.
- **ADA Title III / state accessibility laws:** accessibility litigation is a
  real risk for public commercial sites. Keep the WCAG 2.2 AA target and get a
  manual audit (keyboard, screen reader, contrast, forms) before a paid launch.
- **Financial promotion / adviser licensing:** the landing page and terms state
  that this is research software, not investment advice, and that live trading
  is broker-dependent and user-authorized. Do not add performance claims,
  "guaranteed" returns, testimonials about profits, or signals without a
  jurisdiction-specific review. Some jurisdictions restrict marketing of trading
  software or require adviser registration.

### Copyright and trademarks

- Do not use the Netflix name, logo, sound mark or artwork in the product. The
  current palette is a colour reference only; the comment "Netflix red" is
  internal and no Netflix asset ships.
- TradingView widgets are embedded under TradingView's own terms and are
  attributed in the UI. Do not screenshot or redistribute their data as your
  own.
- The project's own images are AI-generated/brand assets. AI output ownership is
  jurisdiction-dependent; confirm the generation provider's commercial terms
  before a paid launch. No EXIF copyright metadata was found in the old assets,
  which is why they were replaced rather than relied on.
- The MIT licence covers the code, not the Omega AI name or logo. If the name is
  used commercially, run a trademark search.
- `@luxalgo/vela-pinets` ships under **AGPL-3.0-only** and is bundled into the
  chart workspace. If you distribute or host a modified build, AGPL source and
  notice obligations may apply. `@luxalgo/vela` itself is Apache-2.0. Confirm
  the combined distribution with counsel, or replace the AGPL component before
  a commercial release.

### Security and data protection

- No hard-coded API keys, provider secrets or analytics IDs were found in the
  frontend. Provider credentials belong in the backend's local configuration.
- The remote-access `API_AUTH_KEY` is entered by the user and kept in browser
  local storage so requests can be authenticated. That is readable by any script
  running on the origin, so a strict CSP, dependency hygiene and HTTPS matter for
  a remote deployment. A future httpOnly-cookie session would be stronger.
- The app forces HTTPS for non-loopback hosts in `index.html`. Public builds must
  also set `SITE_URL=https://…` so the sitemap and robots file do not point at
  localhost.
- Set a real `SITE_URL` and a strong `API_AUTH_KEY` before exposing the app.
  Do not put either in the repository.

## Missing business details (do not invent)

The public pages intentionally do not name a company, postal address, phone
number or email because none was provided and the project is not a hosted
service. If this becomes a commercial site, add:

1. legal entity name and registered address;
2. a monitored contact email and, if required, phone number;
3. governing law and forum (or a separate commercial contract);
4. VAT/tax and consumer cancellation details if anything is sold;
5. a named data-protection contact if a hosted deployment processes personal
   data at scale.

## Decisions still needed

- **Analytics:** not installed. Adding one would create a new processor, a
  consent question and a retention policy. Choose a provider and a lawful basis
  first; do not add a tracker just to have a dashboard.
- **Public forms:** none exist. If a contact, newsletter or demo form is added,
  it needs a stated purpose, consent where required, validation, spam
  protection, retention and a privacy notice update.
- **Hosted deployment:** if the app is offered to others, the operator becomes
  the controller and needs its own terms, privacy notice, security programme and
  support process.

## Verification checklist for a commercial launch

- [ ] Lawyer review in the operating jurisdiction.
- [ ] `SITE_URL` set to the real HTTPS origin; sitemap and robots regenerated.
- [ ] Cookie choice tested with the network panel: essential-only makes zero
      TradingView requests; allow loads them.
- [ ] Keyboard-only pass and screen-reader spot check on public pages.
- [ ] Contrast and 200% zoom check.
- [ ] Mobile 320/390 px overflow check.
- [ ] Trademark search for the product name.
- [ ] Image and font licence review.
- [ ] Security review of remote access, CSP and API key storage.
