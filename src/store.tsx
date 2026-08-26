import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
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
import { hashPin, newSalt, pinLooksValid, UNLOCK_KEY } from './pin'
import { exportJson, loadData, parseImport, saveData } from './storage'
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
  dismissPersistError: () => void
  unlock: (pin: string) => Promise<{ ok: true } | Err>
  setPin: (pin: string) => Promise<{ ok: true } | Err>
  clearPin: (pin: string) => Promise<{ ok: true } | Err>
}

const StoreContext = createContext<DebtbookStore | null>(null)

function stamp() {
  return { id: newId(), createdAt: nowIso(), personId: newId() }
}

export function DebtbookProvider({ children }: { children: ReactNode }) {
  const hydration = useMemo(() => loadData(), [])
  const [data, setData] = useState<DebtbookData>(() => hydration.data)
  const [persistError, setPersistError] = useState<string | null>(
    hydration.status === 'recovered' ? 'Restored from a backup copy' : null,
  )
  const [persistBlocked, setPersistBlocked] = useState(hydration.status === 'unreadable')
  const [undoDepth, setUndoDepth] = useState(0)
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

  useEffect(() => {
    if (skipPersist.current) return
    const result = saveData(data)
    if (!result.ok) setPersistError(result.error)
  }, [data])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== 'debtbook.v1' && e.key !== null) return
      const next = loadData()
      if (next.status === 'unreadable') return
      setData(next.data)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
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
        setData((prev) => {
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
        setData((prev) => {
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
        setData((prev) => {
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
        setData((prev) => {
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
        setData((prev) => {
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
        setData((prev) => {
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
        setData((prev) => {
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
        setData(snap)
        return true
      },
      exportBlob() {
        return exportJson(data)
      },
      importBlob(raw) {
        const parsed = parseImport(raw)
        if (!parsed) return { ok: false, error: 'That file is not a valid Debtbook backup' }
        let snapshot: DebtbookData | null = null
        setData((prev) => {
          snapshot = prev
          return parsed
        })
        if (snapshot) remember(snapshot)
        return { ok: true }
      },
      startFresh() {
        skipPersist.current = false
        setPersistBlocked(false)
        setPersistError(null)
        undoRef.current = []
        setUndoDepth(0)
        const fresh = emptyData()
        saveData(fresh)
        setData(fresh)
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
        setData((prev) => {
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
        setData((prev) => {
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
    }
  }, [data, persistError, persistBlocked, locked, undoDepth])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useDebtbook() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDebtbook must be used inside DebtbookProvider')
  return ctx
}
