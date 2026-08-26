import type { DebtbookData, Direction, Kind, Person, PersonRow, Tx } from './types'

export function formatMoney(amount: number): string {
  const whole = Number.isInteger(amount)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(amount)
}

export function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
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
  const cleaned = raw.replace(/,/g, '').trim()
  if (!cleaned) return null
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.round(n * 100) / 100
}

export function balanceFor(txs: Tx[], personId: string, direction: Direction): number {
  return txs
    .filter((t) => t.personId === personId && t.direction === direction)
    .reduce((sum, t) => sum + (t.kind === 'debt' ? t.amount : -t.amount), 0)
}

export function totalOpen(data: DebtbookData, direction: Direction): number {
  return data.people.reduce((sum, person) => {
    return sum + Math.max(0, balanceFor(data.txs, person.id, direction))
  }, 0)
}

export function peopleForDirection(data: DebtbookData, direction: Direction): PersonRow[] {
  const rows: PersonRow[] = []
  for (const person of data.people) {
    const mine = data.txs.filter((t) => t.personId === person.id && t.direction === direction)
    if (mine.length === 0) continue
    const remaining = Math.max(
      0,
      mine.reduce((sum, t) => sum + (t.kind === 'debt' ? t.amount : -t.amount), 0),
    )
    const lastDate = mine.reduce((latest, t) => (t.date > latest ? t.date : latest), mine[0].date)
    rows.push({ person, remaining, lastDate, txCount: mine.length })
  }
  rows.sort((a, b) => {
    if (a.remaining !== b.remaining) return b.remaining - a.remaining
    if (a.lastDate && b.lastDate && a.lastDate !== b.lastDate) return b.lastDate.localeCompare(a.lastDate)
    return a.person.name.localeCompare(b.person.name)
  })
  return rows
}

export function txsForPerson(data: DebtbookData, personId: string, direction: Direction): Tx[] {
  return data.txs
    .filter((t) => t.personId === personId && t.direction === direction)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date)
      return b.createdAt.localeCompare(a.createdAt)
    })
}

export function findPersonByName(people: Person[], name: string): Person | undefined {
  const key = name.trim().toLowerCase()
  return people.find((p) => p.name.trim().toLowerCase() === key)
}

export function suggestedKind(remaining: number): Kind {
  return remaining > 0 ? 'payment' : 'debt'
}

export function clampPayment(amount: number, remaining: number): { amount: number; clamped: boolean } {
  if (amount <= remaining) return { amount, clamped: false }
  return { amount: remaining, clamped: true }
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
