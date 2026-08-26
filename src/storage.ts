import type { DebtbookData } from './types'

export const STORAGE_KEY = 'debtbook.v1'

export function emptyData(): DebtbookData {
  return { version: 1, people: [], txs: [] }
}

export function loadData(): DebtbookData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyData()
    const parsed = JSON.parse(raw) as DebtbookData
    if (parsed?.version !== 1 || !Array.isArray(parsed.people) || !Array.isArray(parsed.txs)) {
      return emptyData()
    }
    return parsed
  } catch {
    return emptyData()
  }
}

export function saveData(data: DebtbookData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}
