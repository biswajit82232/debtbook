import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  currencySymbol,
  formatMoney,
  minorToInput,
  NAME_MAX,
  parseAmount,
  remainingOf,
  REASON_MAX,
  tap,
  todayISO,
} from '../lib'
import { useDebtbook } from '../store'
import type { Direction, Tx } from '../types'
import { Sheet } from './Sheet'

type Props = {
  open: boolean
  direction: Direction
  personId?: string
  editing?: Tx | null
  onClose: () => void
  onSaved: (info: { personId: string; clamped: boolean; direction: Direction; edited: boolean }) => void
  onError: (message: string) => void
}

export function AddSheet({ open, direction, personId, editing, onClose, onSaved, onError }: Props) {
  const { data, addTx, updateTx } = useDebtbook()
  const [name, setName] = useState('')
  const [selectedId, setSelectedId] = useState<string | undefined>(personId)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO)
  const [dueDate, setDueDate] = useState('')
  const [reason, setReason] = useState('')
  const [dir, setDir] = useState<Direction>(direction)
  const amountRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  })

  useEffect(() => {
    if (!open) return
    const current = dataRef.current
    if (editing) {
      const person = current.people.find((p) => p.id === editing.personId)
      setName(person?.name ?? '')
      setSelectedId(person?.id)
      setAmount(minorToInput(editing.amount))
      setDate(editing.date)
      setDueDate(editing.dueDate ?? '')
      setReason(editing.reason ?? '')
      setDir(editing.direction)
      const t = window.setTimeout(() => amountRef.current?.focus(), 80)
      return () => window.clearTimeout(t)
    }
    const person = personId ? current.people.find((p) => p.id === personId) : undefined
    setName(person?.name ?? '')
    setSelectedId(person?.id)
    setAmount('')
    setDate(todayISO())
    setDueDate('')
    setReason('')
    setDir(direction)
    const t = window.setTimeout(() => {
      if (person) amountRef.current?.focus()
      else nameRef.current?.focus()
    }, 80)
    return () => window.clearTimeout(t)
  }, [open, personId, direction, editing])

  const remaining = useMemo(() => {
    const person =
      (selectedId ? data.people.find((p) => p.id === selectedId) : undefined) ??
      data.people.find((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase())
    if (!person) return 0
    const raw = remainingOf(data, person.id, dir)
    if (editing && editing.personId === person.id && editing.direction === dir) {
      return raw - (editing.kind === 'debt' ? editing.amount : -editing.amount)
    }
    return raw
  }, [data, selectedId, name, dir, editing])

  const suggestions = useMemo(() => {
    if (editing) return []
    const q = name.trim().toLowerCase()
    if (!q) return []
    const list = data.people.filter((p) => p.name.toLowerCase().includes(q))
    return list.slice(0, 12)
  }, [data.people, name, editing])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const parsed = parseAmount(amount)
    if (!parsed) {
      onError('Enter a valid amount')
      return
    }
    if (editing) {
      const result = updateTx({
        id: editing.id,
        amount: parsed,
        date,
        reason,
        direction: dir,
        kind: editing.kind,
        dueDate: editing.kind === 'debt' ? dueDate || undefined : undefined,
      })
      if (!result.ok) {
        onError(result.error)
        return
      }
      tap()
      onSaved({ personId: editing.personId, clamped: result.clamped, direction: dir, edited: true })
      onClose()
      return
    }
    const result = addTx({
      personName: name,
      personId: selectedId,
      amount: parsed,
      date,
      reason,
      direction: dir,
      kind: 'debt',
      dueDate: dueDate || undefined,
    })
    if (!result.ok) {
      onError(result.error)
      return
    }
    tap()
    onSaved({ personId: result.personId, clamped: result.clamped, direction: dir, edited: false })
    onClose()
  }

  const payable = dir === 'i_owe'
  const kind = editing?.kind ?? 'debt'

  return (
    <Sheet open={open} title={editing ? 'Edit entry' : 'New entry'} onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field">
          <span>Party</span>
          <input
            ref={nameRef}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              setSelectedId(undefined)
            }}
            placeholder="Who is this for?"
            autoComplete="off"
            autoCapitalize="words"
            required
            maxLength={NAME_MAX}
            disabled={Boolean(editing)}
          />
        </label>
        {suggestions.length > 0 && (
          <div className="suggest" aria-label="Existing parties">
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

        <div className="seg" role="tablist" aria-label="Which book">
          <button
            type="button"
            role="tab"
            aria-selected={dir === 'i_owe'}
            className={dir === 'i_owe' ? 'on owe' : ''}
            onClick={() => setDir('i_owe')}
          >
            Payable
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dir === 'they_owe'}
            className={dir === 'they_owe' ? 'on owed' : ''}
            onClick={() => setDir('they_owe')}
          >
            Receivable
          </button>
        </div>
        {remaining !== 0 && (
          <p className="hint">
            Open now:{' '}
            <strong>
              {remaining < 0 ? 'Overpaid ' : ''}
              {formatMoney(Math.abs(remaining), data.settings.currency)}
            </strong>
          </p>
        )}

        <label className="field amount">
          <span>Amount</span>
          <div className="rupee">
            <span>{currencySymbol(data.settings.currency)}</span>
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
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </label>

        {kind === 'debt' && (
          <label className="field">
            <span>Due date <em>optional</em></span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
        )}

        <label className="field">
          <span>Reason <em>optional</em></span>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Rent, dinner, emergency…"
            maxLength={REASON_MAX}
          />
        </label>

        <div className="sheet-actions">
          <button type="submit" className={`primary ${dir}`}>
            {kind === 'payment' ? 'Save payment' : payable ? 'Save payable' : 'Save receivable'}
          </button>
          <button type="button" className="ghost" onClick={onClose}>
            Discard
          </button>
        </div>
      </form>
    </Sheet>
  )
}
