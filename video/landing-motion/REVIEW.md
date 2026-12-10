# REVIEW — Omega AI landing page, motion film

41.2 s · 1920×1080 · 30 fps · H.264 + AAC · `renders/omega-landing-motion.mp4`

## What it is

A motion cut of the real landing page (`https://omega-ai.freebuff.site`), captured with
`hyperframes capture` and rebuilt as six editable scenes in the page's own system:
Gelasio display serif, Inter, JetBrains Mono, ground `#050906`–`#0C150F`, leaf `#7EE068`,
signal red `#E50914`.

| # | Scene | In | Out | Beat |
| - | ----- | -- | --- | ---- |
| 1 | hero | 0.0 | 8.4 | portrait already on screen, nav + eyebrow, headline blur-in per word, lede, CTA, agent band |
| 2 | features | 8.4 | 15.3 | 2×2 hairline panel draws, cells + bullet dots stagger, four small cards rise, punch into *Quant lab* |
| 3 | flow | 15.3 | 22.5 | rail draws left→right, five nodes pop, step titles highlight, last node opens into the next world |
| 4 | statement | 22.5 | 26.5 | “Every number names its source. Every order waits for a person.” |
| 5 | market | 26.5 | 33.7 | S&P 500 widget: candles build, live close marker, card opens out |
| 6 | end | 33.7 | 41.2 | Ω mark lands and floods green, wordmark wipes in, CTA, URL |

Transitions used: blur swap, zoom-through on a card, ring/iris, object-becomes-the-world,
dip-through-dark. Five kinds; no world crossfades.

## What was checked

- `hyperframes check`: 0 errors in lint, runtime, layout, motion, contrast and audio.
  Remaining items are craft advisories only (type under the 28 px phone floor — this is a
  faithful rebuild of a 1920 px page, and the longest body lines get less hold than the
  heuristic wants).
- Frames sampled from the **rendered mp4** at 0 s, 1 s, 3 s, 11 s, 19.5 s, 25 s, 31 s,
  38.5 s: fonts resolved (Gelasio, not a fallback), agent image present, nothing clipped.
- Seams sampled at 8.35/8.55, 15.35/15.5, 22.45/22.7, 33.65/33.9: no dead or black frame
  on either side of any cut.
- First frame carries the agent portrait, so the social thumbnail is not empty.
- Audio **measured, not heard** (`hyperframes audio`): onsets land on the picture beats at
  0.09, 0.53, 7.57, 8.49, 9.97, 13.92, 15.39, 16.37, 22.55, 26.59, 32.89, 33.81 s.
  Integrated −15.9 LUFS, true peak −7.2 dBTP, 0 clipped samples.

## Known limits

- **No music bed.** There is no HeyGen sign-in on this machine, so the music catalog is
  unavailable. The film carries bundled SFX only, and is silent from 35.8 s to the end.
  To add a bed: install the HeyGen CLI (`hyperframes auth login`) and re-run
  `hyperframes media-use resolve --type bgm --intent "…"`, or drop a track in `assets/`
  and it can be timed to the cuts.
- Small type is at page scale (12–15 px), below the 28 px phone-readable floor. Watch on a
  phone and the body copy in the cards is small; the headlines carry it.
- The market card is the landing page's TradingView widget slot, drawn as a graphic with
  no price axis and no quote values, so it invents no market data.
