import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { clampPayment, findPersonByName, newId, nowIso } from './lib'
import { loadData, saveData } from './storage'
import type { DebtbookData, Direction, Kind, Tx } from './types'

type AddTxInput = {
  personName: string
  personId?: string
  amount: number
  date: string
  reason?: string
  direction: Direction
  kind: Kind
}

type DebtbookStore = {
  data: DebtbookData
  addTx: (input: AddTxInput) => { ok: true; personId: string; clamped: boolean } | { ok: false; error: string }
  payRemaining: (personId: string, direction: Direction, date: string) => { ok: true } | { ok: false; error: string }
  deleteTx: (id: string) => void
  undo: () => boolean
}

const StoreContext = createContext<DebtbookStore | null>(null)

function cloneData(data: DebtbookData): DebtbookData {
  return structuredClone(data)
}

function remainingOf(data: DebtbookData, personId: string, direction: Direction): number {
  return data.txs
    .filter((t) => t.personId === personId && t.direction === direction)
    .reduce((sum, t) => sum + (t.kind === 'debt' ? t.amount : -t.amount), 0)
}

export function DebtbookProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<DebtbookData>(() => loadData())
  const undoRef = useRef<DebtbookData | null>(null)

  useEffect(() => {
    saveData(data)
  }, [data])

  const api = useMemo<DebtbookStore>(() => {
    return {
      data,
      addTx(input) {
        const name = input.personName.trim()
        if (!name) return { ok: false, error: 'Add a person name' }
        if (input.amount <= 0) return { ok: false, error: 'Enter an amount' }

        const existing =
          (input.personId ? data.people.find((p) => p.id === input.personId) : undefined) ??
          findPersonByName(data.people, name)
        const person = existing && existing.name.trim().toLowerCase() === name.toLowerCase()
          ? existing
          : (findPersonByName(data.people, name) ?? { id: newId(), name })

        const remaining = remainingOf(data, person.id, input.direction)
        let amount = input.amount
        let clamped = false
        if (input.kind === 'payment') {
          if (remaining <= 0) return { ok: false, error: 'Nothing left to pay on this side' }
          const next = clampPayment(amount, remaining)
          amount = next.amount
          clamped = next.clamped
        }

        const tx: Tx = {
          id: newId(),
          personId: person.id,
          date: input.date,
          amount,
          reason: input.reason?.trim() || undefined,
          direction: input.direction,
          kind: input.kind,
          createdAt: nowIso(),
        }

        setData((prev) => {
          undoRef.current = cloneData(prev)
          const already = prev.people.some((p) => p.id === person.id)
          return {
            ...prev,
            people: already ? prev.people : [...prev.people, person],
            txs: [...prev.txs, tx],
          }
        })

        return { ok: true, personId: person.id, clamped }
      },
      payRemaining(personId, direction, date) {
        const remaining = remainingOf(data, personId, direction)
        if (remaining <= 0) return { ok: false, error: 'Already settled' }

        const tx: Tx = {
          id: newId(),
          personId,
          date,
          amount: remaining,
          reason: 'Paid in full',
          direction,
          kind: 'payment',
          createdAt: nowIso(),
        }
        setData((prev) => {
          undoRef.current = cloneData(prev)
          return { ...prev, txs: [...prev.txs, tx] }
        })
        return { ok: true }
      },
      deleteTx(id) {
        setData((prev) => {
          undoRef.current = cloneData(prev)
          return { ...prev, txs: prev.txs.filter((t) => t.id !== id) }
        })
      },
      undo() {
        const snap = undoRef.current
        if (!snap) return false
        undoRef.current = null
        setData(snap)
        return true
      },
    }
  }, [data])

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>
}

export function useDebtbook() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useDebtbook must be used inside DebtbookProvider')
  return ctx
}
