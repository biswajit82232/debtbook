import { remainingOf } from './ledger'
import type { Currency, DebtbookData, Direction, Kind, Person, Tx } from './types'

export { remainingOf }
export {
  clampPayment,
  findPersonByName,
  peopleForDirection,
  totalOpen,
  txsForPerson,
  netYouOwe,
  personIsOverdue,
  overdueCount,
  isIsoDate,
  NAME_MAX,
  REASON_MAX,
} from './ledger'

const CURRENCY_LOCALE: Record<Currency, string> = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
}

export function currencySymbol(currency: Currency): string {
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value ?? '₹'
}

export function formatMoney(minor: number, currency: Currency = 'INR'): string {
  const amount = minor / 100
  const whole = Number.isInteger(amount)
  return new Intl.NumberFormat(CURRENCY_LOCALE[currency], {
    style: 'currency',
    currency,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount)
}

export function money(data: DebtbookData, minor: number): string {
  return formatMoney(minor, data.settings.currency)
}

export function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || 'No date'
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  })
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export function avatarTone(name: string): number {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return hash % 6
}

export function parseAmount(raw: string): number | null {
  const cleaned = raw
    .replace(/[₹$€£]/g, '')
    .replace(/,/g, '')
    .trim()
  if (!cleaned || /e/i.test(cleaned)) return null
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned) && !/^\d+\.$/.test(cleaned)) return null
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n <= 0) return null
  const minor = Math.round(n * 100)
  if (minor <= 0) return null
  return minor
}

export function minorToInput(minor: number): string {
  const rupees = minor / 100
  return Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2)
}

export function suggestedKind(remaining: number): Kind {
  return remaining > 0 ? 'payment' : 'debt'
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function newId(): string {
  return crypto.randomUUID()
}

export function tap() {
  try {
    navigator.vibrate?.(10)
  } catch {
    /* ignore */
  }
}

export function otherDirection(direction: Direction): Direction {
  return direction === 'i_owe' ? 'they_owe' : 'i_owe'
}

export type { Person, Tx }
