import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Safe number formatter — returns 0.00 if value is null/undefined/NaN */
export function fmtNum(n: number | null | undefined, decimals = 2): string {
  if (n === null || n === undefined || isNaN(n)) return '0.'.padEnd(decimals + 2, '0')
  return n.toFixed(decimals)
}

/** Format price with symbol-aware decimal places */
export function fmtPrice(n: number | null | undefined, symbol: string): string {
  if (n === null || n === undefined || isNaN(n)) return '—'
  const d = symbol?.includes('JPY') ? 3 
    : symbol?.startsWith('BTC') || symbol?.startsWith('ETH') || symbol?.startsWith('XAU') ? 2 
    : 5
  return n.toFixed(d)
}

/** Format PnL with sign (+/-) */
export function fmtPnl(n: number | null | undefined): string {
  if (n === null || n === undefined || isNaN(n)) return '—'
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}`
}

/** Format percentage with sign */
export function fmtPct(n: number | null | undefined, decimals = 2): string {
  if (n === null || n === undefined || isNaN(n)) return '—'
  return `${n >= 0 ? '+' : ''}${n.toFixed(decimals)}%`
}

/** Format currency */
export function fmtMoney(n: number | null | undefined, cur = 'USD'): string {
  if (n === null || n === undefined || isNaN(n)) return '—'
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 2 }).format(n)
}

/** Safe toFixed with fallback */
export function safeFixed(n: number | null | undefined, d: number, fallback = '—'): string {
  if (n === null || n === undefined || isNaN(n)) return fallback
  return n.toFixed(d)
}
