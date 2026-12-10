# Design

<!-- impeccable:design-schema 1 -->

## Mode

Operate for the workspace. Read for reports and artifacts. Persuade only for the landing page.

## Visual World

**The night desk.** A quiet trading instrument in a black room. The canvas and reading surface stay pitch black; the rail, panels, composer and selected message surfaces are deep green-charcoal shades. Hairline rules and compact type keep the shell quiet, while one green market signal and Netflix-red primary actions carry the decisions. The chart, the numbers, and the current task carry the color. This is not a generic SaaS dashboard and not a neon terminal costume.

**Palette ratio.** Follow 60-30-10: black owns the canvas and long-form reading areas; green and its dark shades own navigation, panels, composer, selection and live state; Netflix red is the scarce action color for primary buttons, send/stop and urgent recovery. Do not turn incidental labels, status dots or selected tabs red.

Preserve the pitch-black background. Do not introduce warm paper surfaces, glass panels, gradient decoration, or full-saturation accent blocks into the workspace.

**The public desk.** The landing page is the same room seen from the doorway: black canvas, a green market signal, and one cinematic red action. Its display type is Georgia (an editorial serif), while body, controls and metadata stay Inter / JetBrains Mono. Sections are numbered like a research index, not stacked as identical cards. The hero portrait is the hooded Omega agent; it belongs to the landing only and never becomes the app logo. The app shell keeps the compact BrandMark, and no fake customer logos, testimonials or performance numbers appear.

The third-party market widgets are a default-on object with an opt-out, not page chrome. Render the live iframes unless the visitor has saved “Essential only”; that state must make zero requests to TradingView. Keep the cookie controls available in the banner and on the cookie policy page.

## The mark

A rounded plate with **one square punched out of it**, and the decision sitting in the hole: the record, and
the single thing that was checked. Three parts on a 256 grid — plate `32–224` at r 24, hole `88–168`, red core
`96–160`.

- **The plate is black (`#000`), never white**, with the opening cut through it and shown white; the core is
  always the signal red (`--signal`, `#e50914`) — the one place red is allowed outside an action, because the
  core *is* the decision. On the black shell the plate merges into the surface and only the opening and the core
  read; on paper the plate reads as a black plaque.
- **Clear space** is one hole-width (80/256 of the mark's height) on every side.
- **Minimum size** 16 px on screen (use `icon-16.svg`, which thickens the plate wall so the hole survives) and
  6 mm in print.
- **Never** close the hole, drop the red core, recolour the plate to green, round the hole's corners, add a
  shadow or outline, or rebuild the shape.
- **Files**: masters and exports live in `design/logos-v3/`; the app component is
  `frontend/src/components/common/BrandMark.tsx`, and the usage rules are in `design/logos-v3/BRAND-GUIDELINES.md`.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--background` | `0 0% 0%` (#000) | page and workspace |
| `--card` | `125 24% 9%` (deep green-charcoal) | panel, rail, composer |
| `--popover` | `125 21% 11%` | floating menus and dialogs |
| `--muted` | `125 18% 14%` | selected or grouped surface |
| `--border` | `125 14% 22%` | green-tinted hairline separation |
| `--foreground` | `0 0% 96%` (#f5f5f5) | primary text |
| `--muted-foreground` | `0 0% 64%` | secondary text; neutral so green stays on surfaces |
| `--brand` | `109.6 65.6% 64.3%` (#7ee068) | active, live, product affordance |
| `--brand-foreground` | `0 0% 0%` | text on brand fills |
| `--brand-hover` | `110.2 72.7% 71%` (#93ec7e) | brand hover |
| `--signal` | `357 92.4% 46.7%` (#e50914) | primary actions, active navigation, landing CTA |
| `--signal-foreground` | `0 0% 100%` | text on signal red |
| `--signal-hover` | `356.8 92.4% 36.3%` (#b20710) | signal hover |
| `--up` | `142 71% 45%` | positive performance only |
| `--down` | `0 62% 50%` | negative performance only |
| `--warning` | `38 92% 50%` | caution |
| `--info` | `217 91% 60%` | contextual information |

Brand green marks navigation, market data, selection and live state. Signal red marks primary actions only. Profit and loss use their own semantic tokens and always pair color with a sign, arrow, or label.

## Signal red

Red is the product's primary-action color. Use it for the main action on a page, send/stop, and the landing page's “Open the workspace” CTA. A page should keep one dominant red action; secondary actions stay bordered, neutral or green-tinted. Do not use red for active navigation, gain/loss labels, status, charts, destructive confirmations, or consent controls; those keep their semantic or brand tokens. White text on `--signal` is 4.79:1.

## Typography

One family for the workspace: Inter, with JetBrains Mono for code and numerical columns. Fixed rem scale, not fluid headings.

| Role | Size | Weight | Notes |
| --- | --- | --- | --- |
| Micro / kbd | 11px | 500 | keyboard hints only |
| Meta | 12px | 400–500 | timestamps, helper copy |
| Control / table | 13px | 400–500 | compact rows |
| Body | 14px | 400 | default reading size |
| Section | 16px | 600 | panel headings |
| Page | 20px | 600 | route title |
| Landing display | clamp(34px, 4.2vw, 58px) | 400 | Georgia, no tighter than -0.04em |
| Landing hero | clamp(52px, 6.4vw, 92px) | 400 | Georgia, line-height 0.9, tracking -0.045em |

Use tabular numerals for prices, quantities, returns, and timestamps. No 10px body text. No display face in controls or data.

## Layout

- Shell: icon rail at rest (76px), pinned panel (212px), 48px rail on small screens. The rail floats over content while peeking instead of reflowing it.
- Workspace content: 24–32px page padding, 16px on phones. Use the available width for charts and tables; cap reading surfaces at 65–75ch.
- Page header: title, one-sentence description, primary action, optional help. No decorative eyebrow.
- Panels: 1px border, 12px radius, no shadow by default. Overlay dialogs may use an offset soft shadow.
- Spacing base: 4px. Tight groups within 8px; 24px between sections; more above a heading than below it.

## Components

- **Primary button:** primary actions use signal red with white text. 36–40px height, 8px radius.
- **Secondary button:** green-charcoal card fill, 1px green-tinted border, foreground text.
- **Icon button:** 32px minimum on desktop and 44px in touch layouts, visible tooltip, accessible name.
- **Inputs:** 1px border, 8px radius, brand focus ring. Error text sits beside the field and names the recovery.
- **Tabs:** text plus 2px brand underline or subtle brand fill; never a pill for every state.
- **Panels:** one border and one surface. No nested cards for decoration.
- **Tables:** compact but readable, sticky header where scrolling, right-align numerical columns, tabular numerals.
- **Status:** dot + text. Never color alone.
- **Dialogs:** use only for interruption or protected focus. The command palette is a dialog because it takes over the keyboard intentionally.
- **Command palette:** Cmd/Ctrl+K or the rail trigger; searches routes, recent sessions, and symbols.

## States

Every interactive control provides default, hover, focus-visible, active, disabled, and loading. Every data surface provides loading skeleton, empty state that teaches the next step, and an inline error with retry. Focus rings are never removed.

## Motion

150–200ms for controls, 220ms for panels, 300–700ms for one authored entrance. Use exponential ease-out. Motion communicates state: streaming, replay, selection, reveal. Under prefers-reduced-motion, remove transforms and looping decoration.

## Page Archetypes

- **Market workspace (Charts, Options, Correlation):** toolbar, primary canvas, collapsible inspector, status strip.
- **Research ledger (Backtests, Library):** filter row, dense list/table, read-only detail.
- **Execution console (Paper trading, Portfolio):** positions and orders, clear risk figures, confirmation before destructive actions.
- **Operations console (Schedules, Live status):** chronological state, explicit failure and retry.
- **Settings:** section navigation, labeled fields, persisted save state, inline recovery.
- **Assistant:** conversation as the canvas, tool timeline as evidence, composer anchored.
- **Landing:** separate dark-green editorial surface, one section per screen, the Omega agent portrait as the one character image, no dashboard mockup clichés. The primary action is always “Open the workspace” in signal red; green marks the product and section rules. Legal pages use the same chrome but read as documents, not marketing.

## Consent and public metadata

- The TradingView market section is on by default. A saved “Essential only” choice removes every iframe; no other state blocks the live widgets.
- The banner offers “Essential only” and “Keep market widgets”. The choice lives in local storage under `omega.cookie-choice.v1`; the cookie policy page can change it in either direction.
- Public pages set a unique title, description, canonical URL and absolute Open Graph image. Workspace routes are `noindex` and have their own titles via `WorkspaceMeta`.
- Build-time `SITE_URL` must be the real HTTPS origin for a public sitemap; the local fallback is for development only.

## Avoid

Gradient text, decorative glass and blur, glowing cards, oversized rounded cards, card-in-card nesting, colored side-stripe accents above 1px, emoji icons, unlabeled icon buttons, hue-coded-only status, and modals for ordinary inline work.

## Verification

Check at 1440, 1024, 768, and 390px. Confirm no horizontal overflow, visible focus on every control, readable contrast, 44px touch targets, reduced-motion behavior, and RTL mirroring. Run typecheck, tests, and production build before shipping.
