import type { SymbolDescriptor } from "@luxalgo/vela";
import { BinanceProvider } from "@luxalgo/vela/providers/binance";
import { SYMBOL_CATALOG } from "./symbols";

/** The catalog rows whose data Binance serves: spot USDT/USD pairs. */
export const CRYPTO_CATALOG: SymbolDescriptor[] = SYMBOL_CATALOG.filter(
  (row) => row.type === "crypto" && row.prefix === "BINANCE",
).map(({ ticker, description, type, prefix }) => ({ ticker, description, type, prefix }));

/**
 * The bundled keyless Binance provider, fronted by the app's crypto catalog.
 *
 * A bare ticker resolves to the first registered provider whose symbol index
 * already contains it. Binance answers `listSymbols` only after enumerating its
 * whole exchange, while the gateway's static catalog answers instantly — so a
 * plain `new BinanceProvider()` registered next to `VibeProvider` lost `BTCUSDT`
 * to the gateway on the first paint. Answering from the catalog makes the index
 * available immediately, so the provider registered first wins the routing.
 *
 * Only the symbol index changes: history, the live kline WebSocket (with its
 * polling fallback), symbol metadata and icons are all the bundled provider's,
 * so `BTCUSDT` and `ETHUSDT` tick straight from Binance in the browser.
 */
export class BinanceCryptoProvider extends BinanceProvider {
  private readonly catalog: SymbolDescriptor[];

  constructor(catalog: SymbolDescriptor[] = CRYPTO_CATALOG) {
    super();
    this.catalog = catalog;
  }

  async listSymbols(): Promise<SymbolDescriptor[]> {
    return this.catalog;
  }

  async getBars(ticker: string, timeframe: string, range: Parameters<BinanceProvider["getBars"]>[2]) {
    return super.getBars(ticker, normalizeCryptoTimeframe(timeframe), range);
  }

  subscribe(ticker: string, timeframe: string, onBar: Parameters<BinanceProvider["subscribe"]>[2]) {
    return super.subscribe(ticker, normalizeCryptoTimeframe(timeframe), onBar);
  }
}

/**
 * Vela's canonical month is `1M`; the bundled provider's timeframe table only
 * knows `M` and lowercases everything else, so it reads `1M` as one MINUTE and
 * the month chip paints minute bars. Normalize before delegating; every other
 * timeframe (`1`, `5`, `60`, `240`, `1D`, `W`, `M`) already maps correctly.
 */
export function normalizeCryptoTimeframe(timeframe: string): string {
  return timeframe === "1M" ? "M" : timeframe;
}
