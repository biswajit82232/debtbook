import { describe, expect, it } from 'vitest'
import {
  applyAddTx,
  applyDeleteTx,
  applyPayRemaining,
  applyRenamePerson,
  emptyData,
  peopleForDirection,
  remainingOf,
  sanitizeData,
  totalOpen,
} from './ledger'

const stamp = { id: 'tx-1', createdAt: '2026-01-01T00:00:00.000Z', personId: 'p-1' }

function addDebt(amount = 10000, name = 'Ravi') {
  const result = applyAddTx(
    emptyData(),
    {
      personName: name,
      amount,
      date: '2026-01-01',
      direction: 'i_owe',
      kind: 'debt',
    },
    stamp,
  )
  if (!result.ok) throw new Error(result.error)
  return result
}

describe('applyAddTx', () => {
  it('creates a person and debt', () => {
    const result = addDebt()
    expect(result.personId).toBe('p-1')
    expect(result.data.people).toHaveLength(1)
    expect(remainingOf(result.data, 'p-1', 'i_owe')).toBe(10000)
  })

  it('clamps a payment to remaining using current data', () => {
    const seeded = addDebt().data
    const first = applyAddTx(
      seeded,
      { personName: 'Ravi', amount: 8000, date: '2026-01-02', direction: 'i_owe', kind: 'payment' },
      { id: 'tx-2', createdAt: '2026-01-02T00:00:00.000Z' },
    )
    if (!first.ok) throw new Error(first.error)
    const second = applyAddTx(
      first.data,
      { personName: 'Ravi', amount: 8000, date: '2026-01-03', direction: 'i_owe', kind: 'payment' },
      { id: 'tx-3', createdAt: '2026-01-03T00:00:00.000Z' },
    )
    if (!second.ok) throw new Error(second.error)
    expect(second.clamped).toBe(true)
    expect(remainingOf(second.data, 'p-1', 'i_owe')).toBe(0)
  })

  it('rejects a payment when nothing remains', () => {
    const result = applyAddTx(
      emptyData(),
      { personName: 'Ravi', amount: 100, date: '2026-01-01', direction: 'i_owe', kind: 'payment' },
      stamp,
    )
    expect(result.ok).toBe(false)
  })
})

describe('remaining after delete', () => {
  it('shows a negative remainder when a debt is deleted after payment', () => {
    const debt = addDebt().data
    const paid = applyPayRemaining(debt, 'p-1', 'i_owe', '2026-01-02', {
      id: 'tx-2',
      createdAt: '2026-01-02T00:00:00.000Z',
    })
    if (!paid.ok) throw new Error(paid.error)
    const deleted = applyDeleteTx(paid.data, 'tx-1')
    if (!deleted.ok) throw new Error(deleted.error)
    expect(remainingOf(deleted.data, 'p-1', 'i_owe')).toBe(-10000)
    const rows = peopleForDirection(deleted.data, 'i_owe', '2026-01-02')
    expect(rows[0].remaining).toBe(-10000)
    expect(totalOpen(deleted.data, 'i_owe')).toBe(0)
  })

  it('removes a person when their last tx is deleted', () => {
    const debt = addDebt().data
    const deleted = applyDeleteTx(debt, 'tx-1', '2026-01-02T00:00:00.000Z')
    if (!deleted.ok) throw new Error(deleted.error)
    expect(deleted.data.people).toHaveLength(0)
    expect(deleted.data.txs).toHaveLength(0)
    expect(deleted.data.tombstones?.txs).toEqual([{ id: 'tx-1', at: '2026-01-02T00:00:00.000Z' }])
    expect(deleted.data.tombstones?.people).toEqual([{ id: 'p-1', at: '2026-01-02T00:00:00.000Z' }])
  })
})

describe('rename', () => {
  it('renames a person', () => {
    const debt = addDebt().data
    const renamed = applyRenamePerson(debt, 'p-1', 'Dad')
    if (!renamed.ok) throw new Error(renamed.error)
    expect(renamed.data.people[0].name).toBe('Dad')
  })
})

describe('sanitizeData', () => {
  it('migrates v1 rupee amounts to minor units', () => {
    const migrated = sanitizeData({
      version: 1,
      people: [{ id: 'p-1', name: 'Ravi' }],
      txs: [
        {
          id: 'tx-1',
          personId: 'p-1',
          date: '2026-01-01',
          amount: 12.5,
          direction: 'i_owe',
          kind: 'debt',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    expect(migrated?.txs[0].amount).toBe(1250)
    expect(migrated?.version).toBe(2)
  })

  it('drops broken records instead of wiping the book', () => {
    const migrated = sanitizeData({
      version: 2,
      people: [{ id: 'p-1', name: 'Ravi' }, { name: 'no-id' }, { id: 'p-2', name: '  ' }],
      txs: [
        {
          id: 'tx-1',
          personId: 'p-1',
          date: '2026-01-01',
          amount: 500,
          direction: 'i_owe',
          kind: 'debt',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        { id: 'bad', personId: 'missing', date: 'nope', amount: -1 },
      ],
    })
    expect(migrated?.people).toHaveLength(1)
    expect(migrated?.txs).toHaveLength(1)
  })
})
