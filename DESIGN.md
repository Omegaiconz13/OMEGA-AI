# Design

<!-- impeccable:design-schema 1 -->

## Mode

Operate for the workspace. Read for reports and artifacts. Persuade only for the landing page.

## Visual World

**The night desk.** A quiet trading instrument in a black room. The shell is nearly invisible: flat neutral surfaces, hairline rules, compact type, and a single green signal. The chart, the numbers, and the current task carry the color. This is not a generic SaaS dashboard and not a neon terminal costume.

Preserve the pitch-black background. Do not introduce warm paper surfaces, glass panels, gradient decoration, or full-saturation accent blocks into the workspace.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--background` | `0 0% 0%` (#000) | page and workspace |
| `--card` | `0 0% 5%` (#0d0d0d) | panel |
| `--popover` | `0 0% 7%` (#121212) | floating menus and dialogs |
| `--muted` | `0 0% 11%` (#1c1c1c) | selected or grouped surface |
| `--border` | `0 0% 18%` (#2e2e2e) | hairline separation |
| `--foreground` | `0 0% 96%` (#f5f5f5) | primary text |
| `--muted-foreground` | `0 0% 64%` (#a3a3a3) | secondary text |
| `--brand` | `109.6 65.6% 64.3%` (#7ee068) | active, live, primary affordance |
| `--brand-foreground` | `0 0% 0%` | text on brand fills |
| `--brand-hover` | `110.2 72.7% 71%` (#93ec7e) | brand hover |
| `--up` | `142 71% 45%` | positive performance only |
| `--down` | `0 62% 50%` | negative performance only |
| `--warning` | `38 92% 50%` | caution |
| `--info` | `217 91% 60%` | contextual information |

Brand green marks interaction and live state. Profit and loss use their own semantic tokens and always pair color with a sign, arrow, or label.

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
| Landing display | clamp(30px, 3.6vw, 48px) | 400 | no tighter than -0.04em |

Use tabular numerals for prices, quantities, returns, and timestamps. No 10px body text. No display face in controls or data.

## Layout

- Shell: icon rail at rest (76px), pinned panel (212px), 48px rail on small screens. The rail floats over content while peeking instead of reflowing it.
- Workspace content: 24–32px page padding, 16px on phones. Use the available width for charts and tables; cap reading surfaces at 65–75ch.
- Page header: title, one-sentence description, primary action, optional help. No decorative eyebrow.
- Panels: 1px border, 12px radius, no shadow by default. Overlay dialogs may use an offset soft shadow.
- Spacing base: 4px. Tight groups within 8px; 24px between sections; more above a heading than below it.

## Components

- **Primary button:** brand fill, black text, 36–40px height, 8px radius.
- **Secondary button:** transparent or card fill, 1px border, foreground text.
- **Icon button:** 32px minimum on desktop and 44px in touch layouts, visible tooltip, accessible name.
- **Inputs:** 1px border, 8px radius, brand focus ring. Error text sits beside the field and names the recovery.
- **Tabs:** text plus 2px underline or subtle brand fill; never a pill for every state.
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
- **Landing:** separate dark-green editorial surface, one section per screen, real product evidence, no dashboard mockup clichés.

## Avoid

Gradient text, decorative glass and blur, glowing cards, oversized rounded cards, card-in-card nesting, colored side-stripe accents above 1px, emoji icons, unlabeled icon buttons, hue-coded-only status, and modals for ordinary inline work.

## Verification

Check at 1440, 1024, 768, and 390px. Confirm no horizontal overflow, visible focus on every control, readable contrast, 44px touch targets, reduced-motion behavior, and RTL mirroring. Run typecheck, tests, and production build before shipping.
