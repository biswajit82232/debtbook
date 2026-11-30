import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { reconcile, type CloudStatus, type SyncRemote } from './cloud'
import {
  applyAddTx,
  applyDeletePerson,
  applyDeleteTx,
  applyPayRemaining,
  applyRenamePerson,
  applySettings,
  applyUpdateTx,
  emptyData,
  pushUndo,
} from './ledger'
import { newId, nowIso } from './lib'
import { bookHasEntries, markReplaced, undoBook } from './merge'
import { hashPin, newSalt, pinLooksValid, UNLOCK_KEY } from './pin'
import {
  CLOUD_USER_KEY,
  clearKeptLocal,
  exportJson,
  keepLocalBook,
  loadData,
  parseImport,
  readCloudUser,
  readKeptLocal,
  saveData,
  switchCloudOwner,
} from './storage'
import { createLedgerRemote, getSupabase, supabaseEnv } from './supabase'
import type { AddTxInput, DebtbookData, Direction, EditTxInput, Settings } from './types'

type Err = { ok: false; error: string }

type DebtbookStore = {
  data: DebtbookData
  persistError: string | null
  persistBlocked: boolean
  canUndo: boolean
  locked: boolean
  addTx: (input: AddTxInput) => { ok: true; personId: string; clamped: boolean } | Err
  updateTx: (input: EditTxInput) => { ok: true; clamped: boolean } | Err
  payRemaining: (personId: string, direction: Direction, date: string) => { ok: true } | Err
  deleteTx: (id: string) => { ok: true } | Err
  renamePerson: (personId: string, name: string) => { ok: true } | Err
  deletePerson: (personId: string) => { ok: true } | Err
  patchSettings: (patch: Partial<Settings>) => void
  undo: () => boolean
  exportBlob: () => string
  importBlob: (raw: string) => { ok: true } | Err
  startFresh: () => void
  keptLocal: boolean
  restoreKeptLocal: () => { ok: true } | Err
  discardKeptLocal: () => void
  dismissPersistError: () => void
  unlock: (pin: string) => Promise<{ ok: true } | Err>
  setPin: (pin: string) => Promise<{ ok: true } | Err>
  clearPin: (pin: string) => Promise<{ ok: true } | Err>
  cloudConfigured: boolean
  cloudStatus: CloudStatus
  cloudError: string | null
  accountEmail: string | null
  lastSyncedAt: string | null
  signIn: (email: string, password: string) => Promise<{ ok: true } | Err>
  signUp: (email: string, password: string) => Promise<{ ok: true; confirm: boolean } | Err>
  signOut: () => Promise<void>
  syncNow: () => void
}

const StoreContext = createContext<DebtbookStore | null>(null)

function stamp() {
  return { id: newId(), createdAt: nowIso(), personId: newId() }
}

function accountProblem(email: string, password: string): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid email'
  if (password.length < 6) return 'Password must be at least 6 characters'
  return null
}

function authFailure(message: string, fallback: string): string {
  if (/invalid login/i.test(message)) return 'Email or password is wrong'
  if (/already registered|already been registered/i.test(message)) return 'That email is already registered'
  if (/rate limit/i.test(message)) return 'Too many attempts. Wait a moment and try again'
  return fallback
}

export function DebtbookProvider({ children }: { children: ReactNode }) {
  const cloudConfigured = supabaseEnv() != null
  const hydration = useMemo(() => loadData(), [])
  const [data, setData] = useState<DebtbookData>(() => hydration.data)
  const [persistError, setPersistError] = useState<string | null>(
    hydration.status === 'recovered' ? 'Restored from a backup copy' : null,
  )
  const [persistBlocked, setPersistBlocked] = useState(hydration.status === 'unreadable')
  const [undoDepth, setUndoDepth] = useState(0)
  const [cloudStatus, setCloudStatus] = useState<CloudStatus>(cloudConfigured ? 'signed-out' : 'off')
  const [cloudError, setCloudError] = useState<string | null>(null)
  const [accountEmail, setAccountEmail] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [keptLocal, setKeptLocal] = useState(() => readKeptLocal() != null)
  const [locked, setLocked] = useState(() => {
    if (!hydration.data.settings.pinHash) return false
    try {
      return sessionStorage.getItem(UNLOCK_KEY) !== '1'
    } catch {
      return true
    }
  })
  const undoRef = useRef<DebtbookData[]>([])
  const skipPersist = useRef(hydration.status === 'unreadable')
  const dataRef = useRef(data)
  const blockedRef = useRef(persistBlocked)
  const remoteRef = useRef<SyncRemote | null>(null)
  const syncingRef = useRef<Promise<void> | null>(null)
  const syncAgainRef = useRef(false)
  const syncEpochRef = useRef(0)

  const setBook = (value: DebtbookData | ((prev: DebtbookData) => DebtbookData)) => {
    setData((prev) => {
      const next = typeof value === 'function' ? value(prev) : value
      dataRef.current = next
      return next
    })
  }

  const runSync = () => {
    const remote = remoteRef.current
    if (!remote || blockedRef.current) return
    if (syncingRef.current) {
      syncAgainRef.current = true
      return
    }
    const epoch = syncEpochRef.current
    const still = () => syncEpochRef.current === epoch && remoteRef.current === remote
    syncingRef.current = (async () => {
      do {
        syncAgainRef.current = false
        if (!still()) return
        setCloudStatus('syncing')
        const result = await reconcile(
          () => dataRef.current,
          remote,
          (next) => {
            if (!still()) return
            dataRef.current = next
            skipPersist.current = false
            setData(next)
          },
          still,
        )
        if (!still()) return
        if (!result.ok) {
          if ('cancelled' in result) return
          setCloudError(result.error)
          setCloudStatus('error')
        } else {
          setCloudError(null)
          setLastSyncedAt(new Date().toISOString())
          setCloudStatus('saved')
        }
      } while (syncAgainRef.current && still())
    })().finally(() => {
      syncingRef.current = null
    })
  }
  const runSyncRef = useRef(runSync)

  useEffect(() => {
    dataRef.current = data
    blockedRef.current = persistBlocked
    runSyncRef.current = runSync
  })

  useEffect(() => {
    if (skipPersist.current) return
    const result = saveData(data)
    if (!result.ok) setPersistError(result.error)
    if (!remoteRef.current || blockedRef.current) return
    const timer = window.setTimeout(() => runSyncRef.current(), 1000)
    return () => window.clearTimeout(timer)
  }, [data])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'debtbook.v1' && e.key !== null) return
      const next = loadData()
      if (next.status === 'unreadable') return
      dataRef.current = next.data
      setData(next.data)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return
    let channel: { unsubscribe: () => Promise<unknown> } | null = null
    const dropChannel = () => {
      const current = channel
      channel = null
      if (current) void current.unsubscribe()
    }
    const { data: auth } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user
      if (!user) {
        syncEpochRef.current += 1
        remoteRef.current = null
        setAccountEmail(null)
        setCloudStatus('signed-out')
        dropChannel()
        return
      }
      setAccountEmail(user.email ?? null)
      remoteRef.current = createLedgerRemote(supabase, user.id)
      if (event === 'TOKEN_REFRESHED') return
      window.setTimeout(() => {
        void (async () => {
        syncEpochRef.current += 1
        if (blockedRef.current) return
        const owner = readCloudUser()
        const switched = switchCloudOwner(localStorage, user.id, dataRef.current)
        if (!switched.ok) {
          setCloudError(switched.error)
          setCloudStatus('error')
          return
        }
        if (switched.swapped) {
          dataRef.current = switched.data
          undoRef.current = []
          setUndoDepth(0)
          saveData(switched.data)
          setData(switched.data)
        }
        const remote = remoteRef.current
        if (!owner && remote && bookHasEntries(dataRef.current)) {
          const pulled = await remote.pull()
          if (!pulled.ok) {
            try {
              localStorage.removeItem(CLOUD_USER_KEY)
            } catch {
              /* the next sign-in retries this decision */
            }
            setCloudError(pulled.error)
            setCloudStatus('error')
            return
          }
          if (pulled.row && bookHasEntries(pulled.row.data)) {
            keepLocalBook(localStorage, dataRef.current)
            setKeptLocal(true)
            const blank = emptyData()
            dataRef.current = blank
            saveData(blank)
            setData(blank)
            setPersistError('This phone’s book was kept separate. You can bring it back in Settings.')
          }
        }
        dropChannel()
        channel = supabase
          .channel(`ledger-${user.id}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'ledgers', filter: `user_id=eq.${user.id}` }, () => {
            runSyncRef.current()
          })
          .subscribe()
        runSyncRef.current()
        })()
      }, 0)
    })
    const onVisible = () => {
      if (document.visibilityState === 'visible') runSyncRef.current()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      auth.subscription.unsubscribe()
      dropChannel()
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const remember = (prev: DebtbookData) => {
    undoRef.current = pushUndo(undoRef.current, prev)
    setUndoDepth(undoRef.current.length)
    skipPersist.current = false
    setPersistBlocked(false)
  }

  const api = useMemo<DebtbookStore>(() => {
    return {
      data,
      persistError,
      persistBlocked,
      canUndo: undoDepth > 0,
      locked,
      addTx(input) {
        const s = stamp()
        let out: { ok: true; personId: string; clamped: boolean } | Err = { ok: false, error: 'Could not save' }
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          const result = applyAddTx(prev, input, s)
          if (!result.ok) {
            out = result
            return prev
          }
          snapshot = prev
          out = { ok: true, personId: result.personId, clamped: result.clamped }
          return result.data
        })
        if (out.ok && snapshot) remember(snapshot)
        return out
      },
      updateTx(input) {
        let out: { ok: true; clamped: boolean } | Err = { ok: false, error: 'Could not save' }
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          const result = applyUpdateTx(prev, input)
          if (!result.ok) {
            out = result
            return prev
          }
          snapshot = prev
          out = { ok: true, clamped: result.clamped }
          return result.data
        })
        if (out.ok && snapshot) remember(snapshot)
        return out
      },
      payRemaining(personId, direction, date) {
        const s = stamp()
        let out: { ok: true } | Err = { ok: false, error: 'Could not save' }
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          const result = applyPayRemaining(prev, personId, direction, date, s)
          if (!result.ok) {
            out = result
            return prev
          }
          snapshot = prev
          out = { ok: true }
          return result.data
        })
        if (out.ok && snapshot) remember(snapshot)
        return out
      },
      deleteTx(id) {
        let out: { ok: true } | Err = { ok: false, error: 'Could not save' }
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          const result = applyDeleteTx(prev, id)
          if (!result.ok) {
            out = result
            return prev
          }
          snapshot = prev
          out = { ok: true }
          return result.data
        })
        if (out.ok && snapshot) remember(snapshot)
        return out
      },
      renamePerson(personId, name) {
        let out: { ok: true } | Err = { ok: false, error: 'Could not save' }
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          const result = applyRenamePerson(prev, personId, name)
          if (!result.ok) {
            out = result
            return prev
          }
          snapshot = prev
          out = { ok: true }
          return result.data
        })
        if (out.ok && snapshot) remember(snapshot)
        return out
      },
      deletePerson(personId) {
        let out: { ok: true } | Err = { ok: false, error: 'Could not save' }
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          const result = applyDeletePerson(prev, personId)
          if (!result.ok) {
            out = result
            return prev
          }
          snapshot = prev
          out = { ok: true }
          return result.data
        })
        if (out.ok && snapshot) remember(snapshot)
        return out
      },
      patchSettings(patch) {
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          snapshot = prev
          return applySettings(prev, patch)
        })
        if (snapshot) remember(snapshot)
      },
      undo() {
        const snap = undoRef.current.pop()
        if (!snap) return false
        setUndoDepth(undoRef.current.length)
        skipPersist.current = false
        setBook(undoBook(dataRef.current, snap, nowIso()))
        return true
      },
      exportBlob() {
        return exportJson(data)
      },
      importBlob(raw) {
        const parsed = parseImport(raw)
        if (!parsed) return { ok: false, error: 'That file is not a valid Debtbook backup' }
        const replaced = markReplaced(parsed, nowIso())
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          snapshot = prev
          return replaced
        })
        if (snapshot) remember(snapshot)
        return { ok: true }
      },
      startFresh() {
        skipPersist.current = false
        setPersistBlocked(false)
        setPersistError(null)
        remember(dataRef.current)
        const fresh = markReplaced(emptyData(), nowIso())
        saveData(fresh)
        setBook(fresh)
      },
      keptLocal,
      restoreKeptLocal() {
        const kept = readKeptLocal()
        if (!kept) return { ok: false, error: 'Nothing was set aside' }
        remember(dataRef.current)
        setBook(markReplaced(kept, nowIso()))
        clearKeptLocal()
        setKeptLocal(false)
        return { ok: true }
      },
      discardKeptLocal() {
        clearKeptLocal()
        setKeptLocal(false)
      },
      dismissPersistError() {
        setPersistError(null)
      },
      async unlock(pin) {
        const { pinHash, pinSalt } = data.settings
        if (!pinHash || !pinSalt) {
          setLocked(false)
          return { ok: true }
        }
        if (!pinLooksValid(pin)) return { ok: false, error: 'PIN must be 4–8 digits' }
        const hashed = await hashPin(pin, pinSalt)
        if (hashed !== pinHash) return { ok: false, error: 'Wrong PIN' }
        try {
          sessionStorage.setItem(UNLOCK_KEY, '1')
        } catch {
          /* ignore */
        }
        setLocked(false)
        return { ok: true }
      },
      async setPin(pin) {
        if (!pinLooksValid(pin)) return { ok: false, error: 'PIN must be 4–8 digits' }
        const pinSalt = newSalt()
        const pinHashValue = await hashPin(pin, pinSalt)
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          snapshot = prev
          return applySettings(prev, { pinHash: pinHashValue, pinSalt })
        })
        if (snapshot) remember(snapshot)
        try {
          sessionStorage.setItem(UNLOCK_KEY, '1')
        } catch {
          /* ignore */
        }
        setLocked(false)
        return { ok: true }
      },
      async clearPin(pin) {
        const { pinHash, pinSalt } = data.settings
        if (pinHash && pinSalt) {
          if (!pinLooksValid(pin)) return { ok: false, error: 'Enter the current PIN' }
          const hashed = await hashPin(pin, pinSalt)
          if (hashed !== pinHash) return { ok: false, error: 'Wrong PIN' }
        }
        let snapshot: DebtbookData | null = null
        setBook((prev) => {
          snapshot = prev
          return applySettings(prev, { pinHash: undefined, pinSalt: undefined })
        })
        if (snapshot) remember(snapshot)
        try {
          sessionStorage.removeItem(UNLOCK_KEY)
        } catch {
          /* ignore */
        }
        setLocked(false)
        return { ok: true }
      },
      cloudConfigured,
      cloudStatus,
      cloudError,
      accountEmail,
      lastSyncedAt,
      async signIn(email, password) {
        const supabase = getSupabase()
        if (!supabase) return { ok: false, error: 'Cloud sync is not configured' }
        const problem = accountProblem(email.trim(), password)
        if (problem) return { ok: false, error: problem }
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) return { ok: false, error: authFailure(error.message, 'Could not sign in') }
        return { ok: true }
      },
      async signUp(email, password) {
        const supabase = getSupabase()
        if (!supabase) return { ok: false, error: 'Cloud sync is not configured' }
        const problem = accountProblem(email.trim(), password)
        if (problem) return { ok: false, error: problem }
        const { data: created, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}` },
        })
        if (error) return { ok: false, error: authFailure(error.message, 'Could not create the account') }
        return { ok: true, confirm: !created.session }
      },
      async signOut() {
        const supabase = getSupabase()
        syncEpochRef.current += 1
        remoteRef.current = null
        if (supabase) await supabase.auth.signOut()
        setAccountEmail(null)
        setCloudStatus(cloudConfigured ? 'signed-out' : 'off')
      },
      syncNow() {
        runSyncRef.current()
      },
    }
  }, [data, persistError, persistBlocked, locked, undoDepth, cloudConfigured, cloudStatus, cloudError, accountEmail, lastSyncedAt, keptLocal])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useDebtbook() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDebtbook must be used inside DebtbookProvider')
  return ctx
}
