# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Traders, researchers, and technically fluent operators who run their own market research and want an AI desk they can inspect. They work across US, European, UK, Japanese, Korean, Chinese, Hong Kong, Canadian, Brazilian, and Australian venues, often in long sessions that mix a question, a backtest, a chart, and a paper trade.

## Product Purpose

Omega AI is a local-first trading research desk. It lets one person ask a market question, run a backtest, compare the evidence, rehearse a trade on a chart, and keep the result — with the data source and every assumption visible. Success is a decision the user can defend, not a chat reply that sounds confident.

## Positioning

The app pairs a general research agent with a real quant workbench: market data routed through explicit providers, deterministic backtests, evidence-backed reports, a paper account, and a chart workspace that can replay history. The product never hides which source produced a number and never sends a broker order without an explicit user decision.

## Operating Context

Runs locally in the browser or the desktop shell. A session is the unit of work: a prompt, the agent's tool timeline, generated reports, and revisions. Market data, models, data sources, broker connections, and scheduled research are configured in Settings. The chart workspace keeps its symbol and interval in the URL so a view is linkable.

## Capabilities and Constraints

- Routes: Assistant, Backtests, Library, Paper trading, Portfolio, Factors, Strategy lab, Charts, Options, Correlation, Schedules, Live status, Settings, and Pixel Office.
- Research is grounded in provider data; missing providers are reported instead of silently substituted.
- Backtests are deterministic; paper trading settles on completed daily bars and sends no broker orders.
- The app is dark-only by design. The workspace background is pure black, and the palette is neutral with one green brand signal.
- Interface copy ships in 11 locales, including two right-to-left languages (Arabic and Persian).
- Charts run on the Vela workspace with PineTS for Pine Script. LuxAlgo-derived indicator content is attributed in-product.
- No customer testimonials, customer counts, performance claims, or licensing claims are available for use.

## Brand Commitments

- Name: Omega AI. The project also uses Vibe-Trading.
- Pitch-black app shell, deep green-charcoal surfaces, green signal accent sampled from the landing page (#7ee068), and scarce Netflix-red primary actions (60-30-10: black / green shades / red).
- Landing page keeps its own dark-green editorial world; it is not the app shell.
- Existing typefaces: Inter for UI, JetBrains Mono for code and numeric data, Georgia for landing display type only.
- Icons come from Lucide; no emoji or unicode glyphs stand in for interface icons.

## Evidence on Hand

- Working routes and components listed above.
- Real symbol catalog in frontend/src/components/charts/symbols.ts.
- Provider and data-integration code in agent/.
- No approved screenshots, customer logos, testimonials, or press assets. Do not invent them.

## Product Principles

1. Show the evidence. A number without a source, window, or assumption is incomplete.
2. Keep the user in command. Research can propose; the user authorizes.
3. Make the next action obvious. Every empty, loading, and error state names the way forward.
4. One desk, one vocabulary. The same task should look and behave the same on every route.
5. The instrument recedes. The market, the numbers, and the decision carry the color.

## Accessibility & Inclusion

Target WCAG 2.2 AA for app chrome and interactive controls. Respect prefers-reduced-motion, support keyboard navigation and visible focus, keep touch targets at least 44px on touch layouts, and mirror layout and directional icons for RTL locales. No product-specific accessibility audit exists yet.
