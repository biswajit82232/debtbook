import { describe, expect, it } from 'vitest'
import { createSyncQueue, reconcile, withTimeout, type RemoteRow, type SyncRemote } from './cloud'
import { emptyData } from './ledger'
import { sameBook } from './merge'
import type { DebtbookData } from './types'

function remoteWith(initial: RemoteRow | null): SyncRemote & { snapshot: () => RemoteRow | null } {
  let row = initial
  return {
    snapshot: () => row,
    async pull() {
      return { ok: true, row: row ? structuredClone(row) : null }
    },
    async push(data, rev) {
      if (rev == null) {
        if (row) return { ok: false, conflict: true }
        row = { rev: 1, data: structuredClone(data) }
        return { ok: true, rev: 1 }
      }
      if (!row || row.rev !== rev) return { ok: false, conflict: true }
      row = { rev: rev + 1, data: structuredClone(data) }
      return { ok: true, rev: rev + 1 }
    },
  }
}

describe('reconcile', () => {
  it('uploads a phone book when the cloud is empty', async () => {
    const local = emptyData()
    local.people = [{ id: 'p-1', name: 'Ravi', updatedAt: '2026-01-01T00:00:00.000Z' }]
    local.txs = [
      {
        id: 'tx-1',
        personId: 'p-1',
        date: '2026-01-01',
        amount: 500,
        direction: 'i_owe',
        kind: 'debt',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    const remote = remoteWith(null)
    const result = await reconcile(
      () => local,
      remote,
      () => {},
    )
    expect(result.ok).toBe(true)
    expect(remote.snapshot()?.rev).toBe(1)
    expect(remote.snapshot()?.data.people[0]?.name).toBe('Ravi')
  })

  it('downloads the cloud book when this phone has nothing newer', async () => {
    let local: DebtbookData = emptyData()
    const remote = remoteWith({
      rev: 3,
      data: {
        ...emptyData(),
        people: [{ id: 'p-2', name: 'Mina', updatedAt: '2026-01-02T00:00:00.000Z' }],
        txs: [
          {
            id: 'tx-2',
            personId: 'p-2',
            date: '2026-01-02',
            amount: 800,
            direction: 'they_owe',
            kind: 'debt',
            createdAt: '2026-01-02T00:00:00.000Z',
            updatedAt: '2026-01-02T00:00:00.000Z',
          },
        ],
      },
    })
    const result = await reconcile(
      () => local,
      remote,
      (next) => {
        local = next
      },
    )
    expect(result).toEqual({ ok: true, rev: 3 })
    expect(local.people[0]?.name).toBe('Mina')
    expect(sameBook(local, remote.snapshot()?.data ?? emptyData())).toBe(true)
  })

  it('retries when the cloud row changed during the upload', async () => {
    const local = emptyData()
    local.people = [{ id: 'p-1', name: 'Ravi', updatedAt: '2026-01-01T00:00:00.000Z' }]
    local.txs = [
      {
        id: 'tx-1',
        personId: 'p-1',
        date: '2026-01-01',
        amount: 500,
        direction: 'i_owe',
        kind: 'debt',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    let row: RemoteRow | null = {
      rev: 1,
      data: emptyData(),
    }
    let raced = false
    const remote: SyncRemote = {
      async pull() {
        return { ok: true, row: row ? structuredClone(row) : null }
      },
      async push(data, rev) {
        if (!raced && rev != null) {
          raced = true
          row = { rev: 2, data: emptyData() }
          return { ok: false, conflict: true }
        }
        row = { rev: (rev ?? 0) + 1, data: structuredClone(data) }
        return { ok: true, rev: row.rev }
      },
    }
    const result = await reconcile(
      () => local,
      remote,
      () => {},
    )
    expect(result).toEqual({ ok: true, rev: 3 })
  })
})

describe('createSyncQueue', () => {
  it('runs a follow-up that arrived while a sync was still going', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const runs: number[] = []
    const queue = createSyncQueue({
      epoch: () => 1,
      ready: () => true,
      run: async () => {
        runs.push(runs.length)
        if (runs.length === 1) await gate
      },
    })
    queue.request()
    queue.request()
    release()
    await gate
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(runs).toEqual([0, 1])
  })

  it('starts a fresh sync after the in-flight one is cancelled', async () => {
    let epoch = 1
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const runs: number[] = []
    const queue = createSyncQueue({
      epoch: () => epoch,
      ready: () => true,
      run: async (still) => {
        runs.push(epoch)
        if (runs.length === 1) {
          await gate
          if (!still()) return
        }
      },
    })
    queue.request()
    queue.request()
    epoch = 2
    release()
    await gate
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(runs).toEqual([1, 2])
  })

  it('does not keep syncing after sign-out', async () => {
    let epoch = 1
    let ready = true
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const runs: number[] = []
    const queue = createSyncQueue({
      epoch: () => epoch,
      ready: () => ready,
      run: async () => {
        runs.push(epoch)
        if (runs.length === 1) await gate
      },
    })
    queue.request()
    queue.request()
    epoch = 2
    ready = false
    release()
    await gate
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(runs).toEqual([1])
  })
})

describe('withTimeout', () => {
  it('reports a hung request instead of waiting forever', async () => {
    const result = await withTimeout(new Promise(() => {}), 5)
    expect(result).toBe('timeout')
  })
})
