import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  balanceFor,
  formatMoney,
  parseAmount,
  suggestedKind,
  tap,
  todayISO,
} from '../lib'
import { useDebtbook } from '../store'
import type { Direction, Kind } from '../types'

type Props = {
  open: boolean
  direction: Direction
  personId?: string
  onClose: () => void
  onSaved: (info: { personId: string; clamped: boolean; direction: Direction }) => void
  onError: (message: string) => void
}

export function AddSheet({ open, direction, personId, onClose, onSaved, onError }: Props) {
  const { data, addTx } = useDebtbook()
  const [name, setName] = useState('')
  const [selectedId, setSelectedId] = useState<string | undefined>(personId)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO)
  const [reason, setReason] = useState('')
  const [dir, setDir] = useState<Direction>(direction)
  const [kind, setKind] = useState<Kind>('debt')
  const [kindTouched, setKindTouched] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const person = personId ? data.people.find((p) => p.id === personId) : undefined
    setName(person?.name ?? '')
    setSelectedId(person?.id)
    setAmount('')
    setDate(todayISO())
    setReason('')
    setDir(direction)
    setKindTouched(false)
    const remaining = person ? balanceFor(data.txs, person.id, direction) : 0
    setKind(suggestedKind(remaining))
    const t = window.setTimeout(() => {
      if (person) amountRef.current?.focus()
      else nameRef.current?.focus()
    }, 80)
    return () => window.clearTimeout(t)
  }, [open, personId, direction, data.people, data.txs])

  const remaining = useMemo(() => {
    const person =
      (selectedId ? data.people.find((p) => p.id === selectedId) : undefined) ??
      data.people.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())
    if (!person) return 0
    return Math.max(0, balanceFor(data.txs, person.id, dir))
  }, [data, selectedId, name, dir])

  useEffect(() => {
    if (!kindTouched) setKind(suggestedKind(remaining))
  }, [remaining, kindTouched])

  const suggestions = useMemo(() => {
    const q = name.trim().toLowerCase()
    if (!q) return data.people.slice(0, 6)
    return data.people.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6)
  }, [data.people, name])

  if (!open) return null

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = parseAmount(amount)
    if (!parsed) {
      onError('Enter a valid amount')
      return
    }
    const result = addTx({
      personName: name,
      personId: selectedId,
      amount: parsed,
      date,
      reason,
      direction: dir,
      kind,
    })
    if (!result.ok) {
      onError(result.error)
      return
    }
    tap()
    onSaved({ personId: result.personId, clamped: result.clamped, direction: dir })
    onClose()
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="sheet-handle" />
        <header className="sheet-head">
          <h2>New entry</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="seg" role="tablist" aria-label="Direction">
          <button type="button" className={dir === 'i_owe' ? 'on owe' : ''} onClick={() => setDir('i_owe')}>
            I owe
          </button>
          <button type="button" className={dir === 'they_owe' ? 'on owed' : ''} onClick={() => setDir('they_owe')}>
            They owe me
          </button>
        </div>

        <label className="field">
          <span>Person</span>
          <input
            ref={nameRef}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setSelectedId(undefined)
            }}
            placeholder="Dad, Ravi, landlord…"
            autoComplete="off"
            autoCapitalize="words"
            required
          />
        </label>
        {suggestions.length > 0 && (
          <div className="suggest">
            {suggestions.map((p) => (
              <button
                type="button"
                key={p.id}
                className={selectedId === p.id ? 'on' : ''}
                onClick={() => {
                  setName(p.name)
                  setSelectedId(p.id)
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        )}

        {remaining > 0 && (
          <p className="hint">
            Remaining on this side: <strong>{formatMoney(remaining)}</strong>
          </p>
        )}

        <div className="seg kind" role="tablist" aria-label="Entry type">
          <button
            type="button"
            className={kind === 'debt' ? 'on' : ''}
            onClick={() => {
              setKind('debt')
              setKindTouched(true)
            }}
          >
            Debt
          </button>
          <button
            type="button"
            className={kind === 'payment' ? 'on' : ''}
            onClick={() => {
              setKind('payment')
              setKindTouched(true)
            }}
          >
            Paid
          </button>
        </div>

        <label className="field amount">
          <span>Amount</span>
          <div className="rupee">
            <span>₹</span>
            <input
              ref={amountRef}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              autoComplete="off"
            />
          </div>
        </label>

        <label className="field">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>

        <label className="field">
          <span>Reason <em>optional</em></span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Rent, dinner, emergency…"
            maxLength={80}
          />
        </label>

        <button type="submit" className={`primary ${dir}`}>
          Save {kind === 'debt' ? 'debt' : 'payment'}
        </button>
      </form>
    </div>
  )
}
