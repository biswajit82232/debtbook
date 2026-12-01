import { describe, expect, it } from 'vitest'
import { BACKUP_KEY, loadData, saveData, STORAGE_KEY, switchCloudOwner } from './storage'
import { emptyData } from './ledger'

function mem(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key) {
      return map.get(key) ?? null
    },
    key(index) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key) {
      map.delete(key)
    },
    setItem(key, value) {
      map.set(key, value)
    },
  }
}

describe('storage', () => {
  it('returns empty for a first visit', () => {
    const result = loadData(mem())
    expect(result.status).toBe('empty')
    expect(result.data.version).toBe(2)
  })

  it('does not treat corrupt JSON as a writable empty book', () => {
    const store = mem()
    store.setItem(STORAGE_KEY, '{not json')
    const result = loadData(store)
    expect(result.status).toBe('unreadable')
    expect(result.data.people).toEqual([])
  })

  it('restores from backup when the main key is corrupt', () => {
    const store = mem()
    const data = emptyData()
    data.people = [{ id: 'p-1', name: 'Ravi' }]
    data.txs = [
      {
        id: 'tx-1',
        personId: 'p-1',
        date: '2026-01-01',
        amount: 500,
        direction: 'i_owe',
        kind: 'debt',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    store.setItem(BACKUP_KEY, JSON.stringify(data))
    store.setItem(STORAGE_KEY, '{broken')
    const result = loadData(store)
    expect(result.status).toBe('recovered')
    expect(result.data.people[0]?.name).toBe('Ravi')
  })

  it('catches a failed write', () => {
    const store = mem()
    store.setItem = () => {
      throw new Error('quota')
    }
    const result = saveData(emptyData(), store)
    expect(result.ok).toBe(false)
  })

  it('stashes the previous account before switching users', () => {
    const store = mem()
    const first = emptyData()
    first.people = [{ id: 'p-1', name: 'Ravi' }]
    first.txs = [
      {
        id: 'tx-1',
        personId: 'p-1',
        date: '2026-01-01',
        amount: 500,
        direction: 'i_owe',
        kind: 'debt',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    const claimed = switchCloudOwner(store, 'user-a', first)
    expect(claimed.ok && claimed.swapped).toBe(false)
    const second = switchCloudOwner(store, 'user-b', first)
    if (!second.ok) throw new Error(second.error)
    expect(second.swapped).toBe(true)
    expect(second.data.people).toEqual([])
    const back = switchCloudOwner(store, 'user-a', second.data)
    if (!back.ok) throw new Error(back.error)
    expect(back.data.people[0]?.name).toBe('Ravi')
  })

  it('round-trips a save', () => {
    const store = mem()
    const data = emptyData()
    expect(saveData(data, store).ok).toBe(true)
    const loaded = loadData(store)
    expect(loaded.status).toBe('ok')
  })
})
