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
