import { emptyData, sanitizeData } from './ledger'
import type { DebtbookData } from './types'

export const STORAGE_KEY = 'debtbook.v1'
export const BACKUP_KEY = 'debtbook.backup'

export type Hydration =
  | { status: 'ok'; data: DebtbookData }
  | { status: 'recovered'; data: DebtbookData }
  | { status: 'empty'; data: DebtbookData }
  | { status: 'unreadable'; data: DebtbookData }

function readKey(store: Storage, key: string): string | null {
  try {
    return store.getItem(key)
  } catch {
    return null
  }
}

function parseBlob(raw: string | null): DebtbookData | null {
  if (!raw) return null
  try {
    return sanitizeData(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function loadData(store: Storage = localStorage): Hydration {
  try {
    const main = parseBlob(readKey(store, STORAGE_KEY))
    if (main) return { status: 'ok', data: main }

    const backup = parseBlob(readKey(store, BACKUP_KEY))
    if (backup) return { status: 'recovered', data: backup }

    const raw = readKey(store, STORAGE_KEY)
    if (!raw) return { status: 'empty', data: emptyData() }
    return { status: 'unreadable', data: emptyData() }
  } catch {
    return { status: 'unreadable', data: emptyData() }
  }
}

export function saveData(
  data: DebtbookData,
  store: Storage = localStorage,
): { ok: true } | { ok: false; error: string } {
  try {
    const json = JSON.stringify(data)
    store.setItem(STORAGE_KEY, json)
    store.setItem(BACKUP_KEY, json)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not save — storage is full or blocked' }
  }
}

export function exportJson(data: DebtbookData): string {
  return `${JSON.stringify(data, null, 2)}\n`
}

export function parseImport(raw: string): DebtbookData | null {
  try {
    return sanitizeData(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export const CLOUD_USER_KEY = 'debtbook.cloudUser'
export const KEPT_LOCAL_KEY = 'debtbook.keptLocal'

export function stashKey(userId: string): string {
  return `debtbook.stash.${userId}`
}

export function readCloudUser(store: Storage = localStorage): string | null {
  try {
    return store.getItem(CLOUD_USER_KEY)
  } catch {
    return null
  }
}

/** Point the on-device book at a signed-in user. A different user's book is stashed first. */
export function switchCloudOwner(
  store: Storage,
  userId: string,
  current: DebtbookData,
): { ok: true; data: DebtbookData; swapped: boolean } | { ok: false; error: string } {
  let owner: string | null
  try {
    owner = store.getItem(CLOUD_USER_KEY)
  } catch {
    return { ok: false, error: 'Could not read this phone’s saved book' }
  }
  if (owner === userId) return { ok: true, data: current, swapped: false }
  try {
    if (owner) {
      store.setItem(stashKey(owner), exportJson(current))
      const raw = store.getItem(stashKey(userId))
      const next = raw ? (parseImport(raw) ?? emptyData()) : emptyData()
      store.setItem(CLOUD_USER_KEY, userId)
      return { ok: true, data: next, swapped: true }
    }
    store.setItem(CLOUD_USER_KEY, userId)
    return { ok: true, data: current, swapped: false }
  } catch {
    return { ok: false, error: 'Could not switch accounts on this phone' }
  }
}

export function keepLocalBook(store: Storage, data: DebtbookData): void {
  store.setItem(KEPT_LOCAL_KEY, exportJson(data))
}

export function readKeptLocal(store: Storage = localStorage): DebtbookData | null {
  try {
    const raw = store.getItem(KEPT_LOCAL_KEY)
    return raw ? parseImport(raw) : null
  } catch {
    return null
  }
}

export function clearKeptLocal(store: Storage = localStorage): void {
  try {
    store.removeItem(KEPT_LOCAL_KEY)
  } catch {
    /* ignore */
  }
}
