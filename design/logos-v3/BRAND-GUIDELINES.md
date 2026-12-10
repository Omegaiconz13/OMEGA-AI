# Omega AI — Logo Guidelines

One page, written for whoever places the mark next.

## 1. The mark

**Idea:** a black rounded plate with one square punched out of it, the opening shown white, and the decision — a
red square — sitting in the middle. On a 256 grid: plate 16–240 (r 28), opening 78–178, red core 96–160.

| Version | File | Use |
|---|---|---|
| Symbol | `mark.svg` (red) · `mark-mono.svg` (`currentColor`) | nav, avatar, app icon, anywhere alone |
| Horizontal lockup | `lockup-horizontal.svg` (ink) · `-dark` (white) | headers, documents, slide titles |
| Stacked lockup | `lockup-stacked.svg` · `-dark` | square formats, covers, stickers |
| Wordmark only | `wordmark.svg` · `-white` · `-mono` | when the symbol is already nearby |
| 16 px cut | `icon-16.svg`, `icon-favicon.svg` | tabs and launchers below 24 px |
| Delivery set | `icons/` | favicon, PWA, Apple touch, maskable |

The wordmark is **JetBrains Mono Medium**, outlined to paths, with the i-dot rebuilt as a square on the grid —
that square is the only letterform modification and should survive any future redraw. JetBrains Mono is
OFL-licensed, so logo use is allowed, but these outlines are the masters: do not re-type the wordmark.

## 2. Clear space

Keep **one hole-width** clear on all four sides, where the hole-width is **80/256 of the mark's height**
(≈ 0.31 × height). The zone scales with the logo. In the lockups the built-in gap already exceeds it.

## 3. Minimum size

| Version | Screen | Print |
|---|---|---|
| Symbol (master) | 24 px | 8 mm |
| Symbol (`icon-16`) | 16 px | 5 mm |
| Horizontal lockup | 96 px wide | 25 mm wide |
| Stacked lockup | 64 px wide | 18 mm wide |

## 4. Colour

| Name | HEX | RGB | Use |
|---|---|---|---|
| Signal red | `#e50914` | 229 9 20 | **the mark**, and primary actions only |
| Ink | `#0d0d0d` | 13 13 13 | wordmark on light grounds, body copy |
| Paper | `#000000` | 0 0 0 | the app canvas, icon tiles |
| Brand green | `#7ee068` | 126 224 104 | live/active UI state — never the mark |

The plate is black and the core is always `#e50914`; the opening is white so the plate reads on any surface.
On the black shell the plate merges and the opening plus core carry the mark. Approved pairs: black plate on
paper · `mark-white.svg` (white plate, black opening) on dark grounds. Never green, never a second accent.

## 5. Typography

- UI: **Inter** (400/500/600). Numerals and code: **JetBrains Mono** (400/500).
- Landing display: **Georgia** — that page has its own editorial voice; it does not apply to the app.
- Web fallbacks: `ui-sans-serif, system-ui` and `ui-monospace`.

## 6. Don'ts

Don't close the hole · don't drop the red core · don't recolour the plate to green · don't round the hole's
corners · don't stretch, squash or rotate the mark · don't add a shadow, outline or gradient · don't place it on
a busy chart without clear space · don't re-type the wordmark.

## 7. Where things live

Masters: `design/logos-v3/` · app component: `frontend/src/components/common/BrandMark.tsx` · web icons:
`frontend/public/` (`favicon.svg`, `favicon.ico`, `pwa-*.png`, `apple-touch-icon.png`) · decisions:
`DESIGN.md` § "The mark".
