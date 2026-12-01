import type {
  AddTxInput,
  Currency,
  DebtbookData,
  Direction,
  EditTxInput,
  Person,
  PersonRow,
  Settings,
  Tombstone,
  Tx,
} from './types'

export const NAME_MAX = 80
export const REASON_MAX = 80
export const MAX_MINOR = 9_99_99_99_999
export const UNDO_LIMIT = 20

const CURRENCIES: Currency[] = ['INR', 'USD', 'EUR', 'GBP']

export function defaultSettings(): Settings {
  return { currency: 'INR', hideSettled: false, notifyOverdue: false }
}

export function emptyData(): DebtbookData {
  return { version: 2, people: [], txs: [], settings: defaultSettings() }
}

export function cloneData(data: DebtbookData): DebtbookData {
  return structuredClone(data)
}

const TOMBSTONE_CAP = 4000

function keepLatestTombs(list: Tombstone[]): Tombstone[] {
  const map = new Map<string, string>()
  for (const tomb of list) {
    const prev = map.get(tomb.id)
    if (!prev || tomb.at > prev) map.set(tomb.id, tomb.at)
  }
  const tombs = [...map.entries()].map(([id, at]) => ({ id, at }))
  tombs.sort((a, b) => (a.at === b.at ? a.id.localeCompare(b.id) : a.at < b.at ? 1 : -1))
  return tombs.slice(0, TOMBSTONE_CAP).sort((a, b) => a.id.localeCompare(b.id))
}

export function addTombstones(
  existing: DebtbookData['tombstones'],
  people: Tombstone[],
  txs: Tombstone[],
): DebtbookData['tombstones'] {
  const nextPeople = keepLatestTombs([...(existing?.people ?? []), ...people])
  const nextTxs = keepLatestTombs([...(existing?.txs ?? []), ...txs])
  if (nextPeople.length === 0 && nextTxs.length === 0) return undefined
  return { people: nextPeople, txs: nextTxs }
}

export function isIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

export function remainingOf(data: DebtbookData, personId: string, direction: Direction): number {
  return data.txs
    .filter((t) => t.personId === personId && t.direction === direction)
    .reduce((sum, t) => sum + (t.kind === 'debt' ? t.amount : -t.amount), 0)
}

export function remainingExcluding(data: DebtbookData, personId: string, direction: Direction, txId: string): number {
  return data.txs
    .filter((t) => t.personId === personId && t.direction === direction && t.id !== txId)
    .reduce((sum, t) => sum + (t.kind === 'debt' ? t.amount : -t.amount), 0)
}

export function clampPayment(amount: number, remaining: number): { amount: number; clamped: boolean } {
  if (remaining <= 0) return { amount: 0, clamped: true }
  if (amount <= remaining) return { amount, clamped: false }
  return { amount: remaining, clamped: true }
}

export function findPersonByName(people: Person[], name: string): Person | undefined {
  const key = name.trim().toLowerCase()
  return people.find((p) => p.name.trim().toLowerCase() === key)
}

export function prunePeople(data: DebtbookData, removedAt?: string): DebtbookData {
  const used = new Set(data.txs.map((t) => t.personId))
  const removed = removedAt ? data.people.filter((p) => !used.has(p.id)) : []
  const tombstones =
    removed.length > 0
      ? addTombstones(
          data.tombstones,
          removed.map((person) => ({ id: person.id, at: removedAt as string })),
          [],
        )
      : data.tombstones
  return { ...data, people: data.people.filter((p) => used.has(p.id)), tombstones }
}

export function personIsOverdue(data: DebtbookData, personId: string, direction: Direction, today: string): boolean {
  if (remainingOf(data, personId, direction) <= 0) return false
  return data.txs.some(
    (t) =>
      t.personId === personId &&
      t.direction === direction &&
      t.kind === 'debt' &&
      t.dueDate &&
      t.dueDate < today,
  )
}

export function peopleForDirection(data: DebtbookData, direction: Direction, today: string): PersonRow[] {
  const other: Direction = direction === 'i_owe' ? 'they_owe' : 'i_owe'
  const rows: PersonRow[] = []
  for (const person of data.people) {
    const mine = data.txs.filter((t) => t.personId === person.id && t.direction === direction)
    if (mine.length === 0) continue
    const remaining = remainingOf(data, person.id, direction)
    const lastDate = mine.reduce((latest, t) => (t.date > latest ? t.date : latest), mine[0].date)
    rows.push({
      person,
      remaining,
      otherRemaining: remainingOf(data, person.id, other),
      lastDate,
      txCount: mine.length,
      overdue: personIsOverdue(data, person.id, direction, today),
    })
  }
  rows.sort((a, b) => {
    if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
    if (a.remaining !== b.remaining) return b.remaining - a.remaining
    if (a.lastDate && b.lastDate && a.lastDate !== b.lastDate) return b.lastDate.localeCompare(a.lastDate)
    return a.person.name.localeCompare(b.person.name)
  })
  return rows
}

export function totalOpen(data: DebtbookData, direction: Direction): number {
  return data.people.reduce((sum, person) => sum + Math.max(0, remainingOf(data, person.id, direction)), 0)
}

export function netYouOwe(data: DebtbookData, personId: string): number {
  return remainingOf(data, personId, 'i_owe') - remainingOf(data, personId, 'they_owe')
}

export function txsForPerson(data: DebtbookData, personId: string, direction: Direction): Tx[] {
  return data.txs
    .filter((t) => t.personId === personId && t.direction === direction)
    .sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date)
      return b.createdAt.localeCompare(a.createdAt)
    })
}

export function overdueCount(data: DebtbookData, today: string): number {
  return data.people.filter(
    (p) => personIsOverdue(data, p.id, 'i_owe', today) || personIsOverdue(data, p.id, 'they_owe', today),
  ).length
}

function resolvePerson(data: DebtbookData, name: string, personId: string | undefined, newId: string): Person {
  const trimmed = name.trim()
  const existing =
    (personId ? data.people.find((p) => p.id === personId) : undefined) ?? findPersonByName(data.people, trimmed)
  if (existing && existing.name.trim().toLowerCase() === trimmed.toLowerCase()) return existing
  return findPersonByName(data.people, trimmed) ?? { id: newId, name: trimmed }
}

export function applyAddTx(
  data: DebtbookData,
  input: AddTxInput,
  stamp: { id: string; createdAt: string; personId?: string },
): { ok: true; data: DebtbookData; personId: string; clamped: boolean } | { ok: false; error: string } {
  const name = input.personName.trim()
  if (!name) return { ok: false, error: 'Add a person name' }
  if (name.length > NAME_MAX) return { ok: false, error: 'Name is too long' }
  if (!Number.isInteger(input.amount) || input.amount <= 0) return { ok: false, error: 'Enter an amount' }
  if (input.amount > MAX_MINOR) return { ok: false, error: 'Amount is too large' }
  if (!isIsoDate(input.date)) return { ok: false, error: 'Pick a valid date' }
  if (input.dueDate && !isIsoDate(input.dueDate)) return { ok: false, error: 'Pick a valid due date' }
  if (input.kind === 'payment' && input.dueDate) {
    /* payments do not carry due dates */
  }

  const person = resolvePerson(data, name, input.personId, stamp.personId ?? stamp.id)
  const remaining = remainingOf(data, person.id, input.direction)
  let amount = input.amount
  let clamped = false
  if (input.kind === 'payment') {
    if (remaining <= 0) return { ok: false, error: 'Nothing left to pay on this side' }
    const next = clampPayment(amount, remaining)
    amount = next.amount
    clamped = next.clamped
  }

  const already = data.people.some((p) => p.id === person.id)
  const tx: Tx = {
    id: stamp.id,
    personId: person.id,
    date: input.date,
    amount,
    reason: input.reason?.trim().slice(0, REASON_MAX) || undefined,
    direction: input.direction,
    kind: input.kind,
    createdAt: stamp.createdAt,
    dueDate: input.kind === 'debt' && input.dueDate ? input.dueDate : undefined,
    updatedAt: stamp.createdAt,
  }
  return {
    ok: true,
    personId: person.id,
    clamped,
    data: {
      ...data,
      people: already ? data.people : [...data.people, { ...person, updatedAt: stamp.createdAt }],
      txs: [...data.txs, tx],
    },
  }
}

export function applyPayRemaining(
  data: DebtbookData,
  personId: string,
  direction: Direction,
  date: string,
  stamp: { id: string; createdAt: string },
): { ok: true; data: DebtbookData } | { ok: false; error: string } {
  if (!isIsoDate(date)) return { ok: false, error: 'Pick a valid date' }
  const remaining = remainingOf(data, personId, direction)
  if (remaining <= 0) return { ok: false, error: 'Already settled' }
  const tx: Tx = {
    id: stamp.id,
    personId,
    date,
    amount: remaining,
    reason: 'Paid in full',
    direction,
    kind: 'payment',
    createdAt: stamp.createdAt,
    updatedAt: stamp.createdAt,
  }
  return { ok: true, data: { ...data, txs: [...data.txs, tx] } }
}

export function applyDeleteTx(
  data: DebtbookData,
  id: string,
  at = new Date().toISOString(),
): { ok: true; data: DebtbookData } | { ok: false; error: string } {
  if (!data.txs.some((t) => t.id === id)) return { ok: false, error: 'Entry not found' }
  return {
    ok: true,
    data: prunePeople(
      {
        ...data,
        txs: data.txs.filter((t) => t.id !== id),
        tombstones: addTombstones(data.tombstones, [], [{ id, at }]),
      },
      at,
    ),
  }
}

export function applyUpdateTx(
  data: DebtbookData,
  input: EditTxInput,
  at = new Date().toISOString(),
): { ok: true; data: DebtbookData; clamped: boolean } | { ok: false; error: string } {
  const current = data.txs.find((t) => t.id === input.id)
  if (!current) return { ok: false, error: 'Entry not found' }
  if (!Number.isInteger(input.amount) || input.amount <= 0) return { ok: false, error: 'Enter an amount' }
  if (input.amount > MAX_MINOR) return { ok: false, error: 'Amount is too large' }
  if (!isIsoDate(input.date)) return { ok: false, error: 'Pick a valid date' }
  if (input.dueDate && !isIsoDate(input.dueDate)) return { ok: false, error: 'Pick a valid due date' }

  let amount = input.amount
  let clamped = false
  if (input.kind === 'payment') {
    const remaining = remainingExcluding(data, current.personId, input.direction, current.id)
    if (remaining <= 0) return { ok: false, error: 'Nothing left to pay on this side' }
    const next = clampPayment(amount, remaining)
    amount = next.amount
    clamped = next.clamped
  }

  const next: Tx = {
    ...current,
    amount,
    date: input.date,
    reason: input.reason?.trim().slice(0, REASON_MAX) || undefined,
    direction: input.direction,
    kind: input.kind,
    dueDate: input.kind === 'debt' && input.dueDate ? input.dueDate : undefined,
    updatedAt: at,
  }
  return {
    ok: true,
    clamped,
    data: { ...data, txs: data.txs.map((t) => (t.id === next.id ? next : t)) },
  }
}

export function applyRenamePerson(
  data: DebtbookData,
  personId: string,
  name: string,
  at = new Date().toISOString(),
): { ok: true; data: DebtbookData } | { ok: false; error: string } {
  const trimmed = name.trim()
  if (!trimmed) return { ok: false, error: 'Add a person name' }
  if (trimmed.length > NAME_MAX) return { ok: false, error: 'Name is too long' }
  const person = data.people.find((p) => p.id === personId)
  if (!person) return { ok: false, error: 'Person not found' }
  const clash = findPersonByName(data.people, trimmed)
  if (clash && clash.id !== personId) return { ok: false, error: 'That name is already used' }
  return {
    ok: true,
    data: { ...data, people: data.people.map((p) => (p.id === personId ? { ...p, name: trimmed, updatedAt: at } : p)) },
  }
}

export function applyDeletePerson(
  data: DebtbookData,
  personId: string,
  at = new Date().toISOString(),
): { ok: true; data: DebtbookData } | { ok: false; error: string } {
  if (!data.people.some((p) => p.id === personId)) return { ok: false, error: 'Person not found' }
  const removedTxs = data.txs.filter((t) => t.personId === personId)
  return {
    ok: true,
    data: {
      ...data,
      people: data.people.filter((p) => p.id !== personId),
      txs: data.txs.filter((t) => t.personId !== personId),
      tombstones: addTombstones(
        data.tombstones,
        [{ id: personId, at }],
        removedTxs.map((t) => ({ id: t.id, at })),
      ),
    },
  }
}

export function applySettings(data: DebtbookData, patch: Partial<Settings>, at = new Date().toISOString()): DebtbookData {
  return { ...data, settings: { ...data.settings, ...patch, updatedAt: at } }
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function asStamp(value: unknown): string | undefined {
  const stamp = asString(value)?.trim()
  if (!stamp || stamp.length > 40) return undefined
  return stamp
}

function sanitizePerson(raw: unknown): Person | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  const id = asString(rec.id)
  const name = asString(rec.name)?.trim()
  if (!id || !name || name.length > NAME_MAX) return null
  const updatedAt = asStamp(rec.updatedAt)
  return updatedAt ? { id, name, updatedAt } : { id, name }
}

function sanitizeTx(raw: unknown, peopleIds: Set<string>, rupeesToMinor: boolean): Tx | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  const id = asString(rec.id)
  const personId = asString(rec.personId)
  const date = asString(rec.date)
  const createdAt = asString(rec.createdAt)
  const direction = rec.direction
  const kind = rec.kind
  const amountRaw = rec.amount
  if (!id || !personId || !peopleIds.has(personId) || !date || !isIsoDate(date) || !createdAt) return null
  if (direction !== 'i_owe' && direction !== 'they_owe') return null
  if (kind !== 'debt' && kind !== 'payment') return null
  if (typeof amountRaw !== 'number' || !Number.isFinite(amountRaw) || amountRaw <= 0) return null
  const amount = rupeesToMinor ? Math.round(amountRaw * 100) : Math.round(amountRaw)
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_MINOR) return null
  const reason = asString(rec.reason)?.trim().slice(0, REASON_MAX)
  const dueDate = asString(rec.dueDate)
  const updatedAt = asStamp(rec.updatedAt)
  return {
    id,
    personId,
    date,
    amount,
    createdAt,
    direction,
    kind,
    reason: reason || undefined,
    dueDate: kind === 'debt' && dueDate && isIsoDate(dueDate) ? dueDate : undefined,
    updatedAt,
  }
}

function sanitizeSettings(raw: unknown): Settings {
  const base = defaultSettings()
  if (!raw || typeof raw !== 'object') return base
  const rec = raw as Record<string, unknown>
  const currency = rec.currency
  return {
    currency: CURRENCIES.includes(currency as Currency) ? (currency as Currency) : base.currency,
    hideSettled: Boolean(rec.hideSettled),
    notifyOverdue: Boolean(rec.notifyOverdue),
    pinHash: asString(rec.pinHash),
    pinSalt: asString(rec.pinSalt),
    updatedAt: asStamp(rec.updatedAt),
  }
}

function sanitizeTombs(raw: unknown): Tombstone[] {
  if (!Array.isArray(raw)) return []
  const tombs: Tombstone[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const id = asString(rec.id)
    const at = asStamp(rec.at)
    if (!id || !at) continue
    tombs.push({ id, at })
  }
  return keepLatestTombs(tombs)
}

export function sanitizeData(raw: unknown): DebtbookData | null {
  if (!raw || typeof raw !== 'object') return null
  const rec = raw as Record<string, unknown>
  if (!Array.isArray(rec.people) || !Array.isArray(rec.txs)) return null
  const version = rec.version
  if (version !== 1 && version !== 2) return null
  const rupeesToMinor = version === 1
  const people: Person[] = []
  const seen = new Set<string>()
  for (const item of rec.people) {
    const person = sanitizePerson(item)
    if (!person || seen.has(person.id)) continue
    seen.add(person.id)
    people.push(person)
  }
  const peopleIds = new Set(people.map((p) => p.id))
  const txs: Tx[] = []
  const txIds = new Set<string>()
  for (const item of rec.txs) {
    const tx = sanitizeTx(item, peopleIds, rupeesToMinor)
    if (!tx || txIds.has(tx.id)) continue
    txIds.add(tx.id)
    txs.push(tx)
  }
  const tombPeople = sanitizeTombs((rec.tombstones as { people?: unknown } | undefined)?.people)
  const tombTxs = sanitizeTombs((rec.tombstones as { txs?: unknown } | undefined)?.txs)
  const clearedAt = asStamp(rec.clearedAt)
  return prunePeople({
    version: 2,
    people,
    txs,
    settings: sanitizeSettings(rec.settings),
    clearedAt,
    tombstones: tombPeople.length || tombTxs.length ? { people: tombPeople, txs: tombTxs } : undefined,
  })
}

export function pushUndo(stack: DebtbookData[], snapshot: DebtbookData): DebtbookData[] {
  const next = [...stack, cloneData(snapshot)]
  return next.length > UNDO_LIMIT ? next.slice(next.length - UNDO_LIMIT) : next
}
