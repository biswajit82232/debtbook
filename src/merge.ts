import type { DebtbookData, Person, Settings, Tombstone, Tx } from './types'
import { defaultSettings } from './ledger'

function cleared(updatedAt: string | undefined, clearedAt: string | undefined): boolean {
  if (!clearedAt) return false
  if (!updatedAt) return true
  return updatedAt < clearedAt
}

function later(a: string | undefined, b: string | undefined): string | undefined {
  if (!a) return b
  if (!b) return a
  return a >= b ? a : b
}

function tombMap(list: Tombstone[] | undefined, clearedAt: string | undefined): Map<string, string> {
  const map = new Map<string, string>()
  for (const tomb of list ?? []) {
    if (clearedAt && tomb.at < clearedAt) continue
    const prev = map.get(tomb.id)
    if (!prev || tomb.at > prev) map.set(tomb.id, tomb.at)
  }
  return map
}

function combineTombs(left: Map<string, string>, right: Map<string, string>): Map<string, string> {
  const map = new Map(left)
  for (const [id, at] of right) {
    const prev = map.get(id)
    if (!prev || at > prev) map.set(id, at)
  }
  return map
}

function mergeById<T extends { id: string; updatedAt?: string }>(
  local: T[],
  remote: T[],
  tombs: Map<string, string>,
  clearedAt: string | undefined,
): { items: T[]; tombs: Tombstone[] } {
  const byId = new Map<string, T>()
  for (const item of [...local, ...remote]) {
    if (cleared(item.updatedAt, clearedAt)) continue
    const prev = byId.get(item.id)
    if (!prev || (item.updatedAt ?? '') >= (prev.updatedAt ?? '')) byId.set(item.id, item)
  }
  const items: T[] = []
  const keptTombs: Tombstone[] = []
  for (const [id, at] of tombs) {
    const winner = byId.get(id)
    if (winner && at < (winner.updatedAt ?? '')) continue
    keptTombs.push({ id, at })
  }
  for (const item of byId.values()) {
    const tomb = tombs.get(item.id)
    if (tomb && tomb >= (item.updatedAt ?? '')) continue
    items.push(item)
  }
  items.sort((a, b) => a.id.localeCompare(b.id))
  keptTombs.sort((a, b) => a.id.localeCompare(b.id))
  return { items, tombs: keptTombs }
}

function mergeSettings(local: Settings, remote: Settings, clearedAt: string | undefined): Settings {
  const left = cleared(local.updatedAt, clearedAt) ? null : local
  const right = cleared(remote.updatedAt, clearedAt) ? null : remote
  if (!left) return right ?? defaultSettings()
  if (!right) return left
  return (right.updatedAt ?? '') >= (left.updatedAt ?? '') ? right : left
}

export function mergeBooks(local: DebtbookData, remote: DebtbookData): DebtbookData {
  const clearedAt = later(local.clearedAt, remote.clearedAt)
  const personTombs = combineTombs(tombMap(local.tombstones?.people, clearedAt), tombMap(remote.tombstones?.people, clearedAt))
  const txTombs = combineTombs(tombMap(local.tombstones?.txs, clearedAt), tombMap(remote.tombstones?.txs, clearedAt))
  const people = mergeById<Person>(local.people, remote.people, personTombs, clearedAt)
  const txs = mergeById<Tx>(local.txs, remote.txs, txTombs, clearedAt)

  const peopleIds = new Set(people.items.map((person) => person.id))
  const keptTxs: Tx[] = []
  const txTombList = [...txs.tombs]
  const txTombIds = new Set(txTombList.map((tomb) => tomb.id))
  for (const tx of txs.items) {
    if (peopleIds.has(tx.personId)) {
      keptTxs.push(tx)
      continue
    }
    const at = personTombs.get(tx.personId) ?? tx.updatedAt ?? tx.createdAt
    if (!txTombIds.has(tx.id)) {
      txTombList.push({ id: tx.id, at })
      txTombIds.add(tx.id)
    }
  }
  const livePeople = people.items.filter((person) => keptTxs.some((tx) => tx.personId === person.id))
  const tombstones =
    people.tombs.length || txTombList.length
      ? {
          people: people.tombs,
          txs: txTombList.sort((a, b) => a.id.localeCompare(b.id)),
        }
      : undefined

  return {
    version: 2,
    people: livePeople,
    txs: keptTxs,
    settings: mergeSettings(local.settings, remote.settings, clearedAt),
    clearedAt,
    tombstones,
  }
}

export function undoBook(current: DebtbookData, snapshot: DebtbookData, at: string): DebtbookData {
  if (current.clearedAt && (!snapshot.clearedAt || snapshot.clearedAt < current.clearedAt)) {
    return markReplaced(snapshot, at)
  }
  return snapshot
}

export function bookHasEntries(data: DebtbookData): boolean {
  return data.people.length > 0 || data.txs.length > 0
}

export function markReplaced(data: DebtbookData, at: string): DebtbookData {
  return {
    version: 2,
    clearedAt: at,
    people: data.people.map((person) => ({ ...person, updatedAt: at })),
    txs: data.txs.map((tx) => ({ ...tx, updatedAt: at })),
    settings: { ...data.settings, updatedAt: at },
  }
}

function canon(data: DebtbookData) {
  const stamp = (list: Tombstone[] | undefined) =>
    [...(list ?? [])]
      .map((tomb) => ({ id: tomb.id, at: tomb.at }))
      .sort((a, b) => a.id.localeCompare(b.id))
  return {
    clearedAt: data.clearedAt ?? '',
    people: [...data.people]
      .map((person) => ({ id: person.id, name: person.name, updatedAt: person.updatedAt ?? '' }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    txs: [...data.txs]
      .map((tx) => ({
        id: tx.id,
        personId: tx.personId,
        date: tx.date,
        amount: tx.amount,
        reason: tx.reason ?? '',
        direction: tx.direction,
        kind: tx.kind,
        createdAt: tx.createdAt,
        dueDate: tx.dueDate ?? '',
        updatedAt: tx.updatedAt ?? '',
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    settings: {
      currency: data.settings.currency,
      hideSettled: data.settings.hideSettled,
      notifyOverdue: data.settings.notifyOverdue,
      pinHash: data.settings.pinHash ?? '',
      pinSalt: data.settings.pinSalt ?? '',
      updatedAt: data.settings.updatedAt ?? '',
    },
    tombstones: {
      people: stamp(data.tombstones?.people),
      txs: stamp(data.tombstones?.txs),
    },
  }
}

export function sameBook(left: DebtbookData, right: DebtbookData): boolean {
  return JSON.stringify(canon(left)) === JSON.stringify(canon(right))
}
