import { describe, expect, it } from 'vitest'
import { emptyData } from './ledger'
import { bookHasEntries, markReplaced, mergeBooks, sameBook, undoBook } from './merge'
import type { DebtbookData, Tx } from './types'

function tx(partial: Pick<Tx, 'id' | 'personId'> & Partial<Tx>): Tx {
  return {
    date: '2026-01-01',
    amount: 1000,
    direction: 'i_owe',
    kind: 'debt',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function book(partial: Partial<DebtbookData> = {}): DebtbookData {
  return {
    ...emptyData(),
    ...partial,
    settings: { ...emptyData().settings, ...partial.settings },
  }
}

describe('mergeBooks', () => {
  it('keeps entries added on either phone', () => {
    const local = book({
      people: [{ id: 'p-1', name: 'Ravi', updatedAt: '2026-01-01T00:00:00.000Z' }],
      txs: [tx({ id: 'tx-1', personId: 'p-1' })],
    })
    const remote = book({
      people: [{ id: 'p-2', name: 'Mina', updatedAt: '2026-01-02T00:00:00.000Z' }],
      txs: [tx({ id: 'tx-2', personId: 'p-2', direction: 'they_owe', updatedAt: '2026-01-02T00:00:00.000Z' })],
    })
    const merged = mergeBooks(local, remote)
    expect(merged.people.map((person) => person.name).sort()).toEqual(['Mina', 'Ravi'])
    expect(merged.txs.map((item) => item.id).sort()).toEqual(['tx-1', 'tx-2'])
  })

  it('lets a newer edit replace the older copy of the same entry', () => {
    const local = book({
      people: [{ id: 'p-1', name: 'Ravi', updatedAt: '2026-01-01T00:00:00.000Z' }],
      txs: [tx({ id: 'tx-1', personId: 'p-1', amount: 1000, updatedAt: '2026-01-01T00:00:00.000Z' })],
    })
    const remote = book({
      people: [{ id: 'p-1', name: 'Dad', updatedAt: '2026-01-03T00:00:00.000Z' }],
      txs: [tx({ id: 'tx-1', personId: 'p-1', amount: 2500, updatedAt: '2026-01-03T00:00:00.000Z' })],
    })
    const merged = mergeBooks(local, remote)
    expect(merged.people[0]?.name).toBe('Dad')
    expect(merged.txs[0]?.amount).toBe(2500)
  })

  it('does not bring back an entry deleted on the other phone', () => {
    const local = book({
      people: [{ id: 'p-1', name: 'Ravi', updatedAt: '2026-01-01T00:00:00.000Z' }],
      txs: [tx({ id: 'tx-1', personId: 'p-1' })],
    })
    const remote = book({
      tombstones: {
        people: [{ id: 'p-1', at: '2026-01-04T00:00:00.000Z' }],
        txs: [{ id: 'tx-1', at: '2026-01-04T00:00:00.000Z' }],
      },
    })
    const merged = mergeBooks(local, remote)
    expect(merged.people).toEqual([])
    expect(merged.txs).toEqual([])
    expect(sameBook(merged, mergeBooks(merged, local))).toBe(true)
  })

  it('drops older cloud rows after a replace', () => {
    const remote = book({
      people: [{ id: 'p-1', name: 'Ravi', updatedAt: '2026-01-01T00:00:00.000Z' }],
      txs: [tx({ id: 'tx-1', personId: 'p-1' })],
    })
    const local = markReplaced(emptyData(), '2026-02-01T00:00:00.000Z')
    const merged = mergeBooks(local, remote)
    expect(merged.txs).toEqual([])
    expect(merged.clearedAt).toBe('2026-02-01T00:00:00.000Z')
  })
})

describe('undoBook', () => {
  it('re-stamps a snapshot that is older than a replace', () => {
    const snapshot = book({
      people: [{ id: 'p-1', name: 'Ravi', updatedAt: '2026-01-01T00:00:00.000Z' }],
      txs: [tx({ id: 'tx-1', personId: 'p-1' })],
    })
    const current = markReplaced(emptyData(), '2026-02-01T00:00:00.000Z')
    const restored = undoBook(current, snapshot, '2026-02-02T00:00:00.000Z')
    expect(restored.clearedAt).toBe('2026-02-02T00:00:00.000Z')
    expect(restored.txs[0]?.updatedAt).toBe('2026-02-02T00:00:00.000Z')
  })

  it('returns the snapshot when it is already newer', () => {
    const snapshot = markReplaced(emptyData(), '2026-03-01T00:00:00.000Z')
    const current = markReplaced(emptyData(), '2026-02-01T00:00:00.000Z')
    expect(undoBook(current, snapshot, '2026-04-01T00:00:00.000Z')).toBe(snapshot)
  })

  it('knows when a book has entries', () => {
    expect(bookHasEntries(emptyData())).toBe(false)
    expect(bookHasEntries(book({ txs: [tx({ id: 'tx-1', personId: 'p-1' })] }))).toBe(true)
  })
})
