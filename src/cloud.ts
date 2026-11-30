import { mergeBooks, sameBook } from './merge'
import type { DebtbookData } from './types'

export type RemoteRow = { rev: number; data: DebtbookData }

export type PushResult = { ok: true; rev: number } | { ok: false; conflict: true } | { ok: false; error: string }

export type SyncRemote = {
  pull: () => Promise<{ ok: true; row: RemoteRow | null } | { ok: false; error: string }>
  push: (data: DebtbookData, rev: number | null) => Promise<PushResult>
}

export type CloudStatus = 'off' | 'signed-out' | 'syncing' | 'saved' | 'error'

export async function reconcile(
  getLocal: () => DebtbookData,
  remote: SyncRemote,
  apply: (data: DebtbookData) => void,
  shouldContinue: () => boolean = () => true,
): Promise<{ ok: true; rev: number } | { ok: false; error: string } | { ok: false; cancelled: true }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!shouldContinue()) return { ok: false, cancelled: true }
    const pulled = await remote.pull()
    if (!shouldContinue()) return { ok: false, cancelled: true }
    if (!pulled.ok) return pulled
    const local = getLocal()
    if (!pulled.row) {
      const inserted = await remote.push(local, null)
      if (!shouldContinue()) return { ok: false, cancelled: true }
      if (inserted.ok) {
        if (!sameBook(getLocal(), local)) continue
        return inserted
      }
      if ('conflict' in inserted) continue
      return inserted
    }
    let merged = mergeBooks(local, pulled.row.data)
    if (!sameBook(merged, getLocal())) {
      merged = mergeBooks(merged, getLocal())
      if (!shouldContinue()) return { ok: false, cancelled: true }
      apply(merged)
    }
    if (sameBook(merged, pulled.row.data)) return { ok: true, rev: pulled.row.rev }
    if (!shouldContinue()) return { ok: false, cancelled: true }
    const pushed = await remote.push(merged, pulled.row.rev)
    if (!shouldContinue()) return { ok: false, cancelled: true }
    if (pushed.ok) {
      if (!sameBook(getLocal(), merged)) continue
      return pushed
    }
    if ('conflict' in pushed) continue
    return pushed
  }
  return { ok: false, error: 'Could not sync — try again' }
}
