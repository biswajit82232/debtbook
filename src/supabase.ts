import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { withTimeout, type PushResult, type SyncRemote } from './cloud'
import { sanitizeData } from './ledger'
import type { DebtbookData } from './types'

let client: SupabaseClient | null | undefined

export function supabaseEnv(): { url: string; anonKey: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null
  return { url, anonKey }
}

export function getSupabase(): SupabaseClient | null {
  if (client !== undefined) return client
  const env = supabaseEnv()
  if (!env) {
    client = null
    return client
  }
  client = createClient(env.url, env.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  return client
}

export function createLedgerRemote(supabase: SupabaseClient, userId: string): SyncRemote {
  return {
    async pull() {
      const raced = await withTimeout(
        supabase.from('ledgers').select('rev, data').eq('user_id', userId).maybeSingle(),
      )
      if (raced === 'timeout') return { ok: false, error: 'Cloud sync timed out' }
      const { data, error } = raced
      if (error) return { ok: false, error: 'Could not download your book' }
      if (!data) return { ok: true, row: null }
      const book = sanitizeData(data.data)
      if (!book) return { ok: false, error: 'Cloud book could not be read' }
      const rev = data.rev
      if (typeof rev !== 'number') return { ok: false, error: 'Cloud book could not be read' }
      return { ok: true, row: { rev, data: book } }
    },
    async push(book, rev) {
      return rev == null ? insertLedger(supabase, userId, book) : updateLedger(supabase, userId, book, rev)
    },
  }
}

async function insertLedger(supabase: SupabaseClient, userId: string, book: DebtbookData): Promise<PushResult> {
  const raced = await withTimeout(
    supabase.from('ledgers').insert({
      user_id: userId,
      rev: 1,
      data: book,
      updated_at: new Date().toISOString(),
    }),
  )
  if (raced === 'timeout') return { ok: false, error: 'Cloud sync timed out' }
  const { error } = raced
  if (!error) return { ok: true, rev: 1 }
  if (error.code === '23505') return { ok: false, conflict: true }
  return { ok: false, error: 'Could not upload your book' }
}

async function updateLedger(
  supabase: SupabaseClient,
  userId: string,
  book: DebtbookData,
  rev: number,
): Promise<PushResult> {
  const raced = await withTimeout(
    supabase
      .from('ledgers')
      .update({
        rev: rev + 1,
        data: book,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('rev', rev)
      .select('rev'),
  )
  if (raced === 'timeout') return { ok: false, error: 'Cloud sync timed out' }
  const { data, error } = raced
  if (error) return { ok: false, error: 'Could not upload your book' }
  if (!data?.length) return { ok: false, conflict: true }
  return { ok: true, rev: rev + 1 }
}
