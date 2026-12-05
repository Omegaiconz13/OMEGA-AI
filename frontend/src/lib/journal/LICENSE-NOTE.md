# Trade Journal core engine

The TypeScript files in this directory are vendored from
[`@luxalgo/journal-core`](https://github.com/LuxAlgo/trade-journal)
(`packages/core`, MIT License, Copyright (c) LuxAlgo) at the upstream
state of 2026-12. The engine is pure domain logic — round-trip matching
(FIFO/LIFO/WAVG), performance metrics, equity curves, daily aggregation
and the open Edge Score — with no IO and no framework, which is why it
drops into the workspace unchanged. Keep edits minimal and upstream
compatible so the vendored copy can track new releases.
