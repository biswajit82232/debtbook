import { useState } from 'react'
import {
  avatarTone,
  formatDate,
  formatMoney,
  initials,
  minorToInput,
  netYouOwe,
  parseAmount,
  remainingOf,
  tap,
  todayISO,
  txsForPerson,
} from '../lib'
import { useDebtbook } from '../store'
import type { Direction, Tx } from '../types'

type Props = {
  personId: string
  direction: Direction
  onBack: () => void
  onAdd: () => void
  onEdit: (tx: Tx) => void
  onPaid: (message: string) => void
  onDeleted: (message: string) => void
  onError: (message: string) => void
  onDirection: (d: Direction) => void
}

export function PersonSheet({
  personId,
  direction,
  onBack,
  onAdd,
  onEdit,
  onPaid,
  onDeleted,
  onError,
  onDirection,
}: Props) {
  const { data, addTx, deleteTx, renamePerson, deletePerson } = useDebtbook()
  const [confirmPay, setConfirmPay] = useState(false)
  const [payDraft, setPayDraft] = useState('')
  const [confirmTx, setConfirmTx] = useState<string | null>(null)
  const [confirmPerson, setConfirmPerson] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const person = data.people.find((p) => p.id === personId)
  const remaining = person ? remainingOf(data, person.id, direction) : 0
  const otherDir: Direction = direction === 'i_owe' ? 'they_owe' : 'i_owe'
  const other = person ? remainingOf(data, person.id, otherDir) : 0
  const net = person ? netYouOwe(data, person.id) : 0
  const txs = person ? txsForPerson(data, person.id, direction) : []
  const currency = data.settings.currency

  if (!person) return null

  const doPay = () => {
    const parsed = parseAmount(payDraft)
    if (!parsed) {
      onError('Enter a valid amount')
      return
    }
    const result = addTx({
      personName: person.name,
      personId: person.id,
      amount: parsed,
      date: todayISO(),
      direction,
      kind: 'payment',
    })
    if (!result.ok) {
      onError(result.error)
      return
    }
    tap()
    setConfirmPay(false)
    onPaid(result.clamped || parsed >= remaining ? 'Paid in full' : 'Payment recorded')
  }

  const saveName = () => {
    const result = renamePerson(person.id, nameDraft)
    if (!result.ok) {
      onError(result.error)
      return
    }
    setEditingName(false)
    tap()
  }

  const removePerson = () => {
    const result = deletePerson(person.id)
    if (!result.ok) {
      onError(result.error)
      return
    }
    tap()
    onDeleted('Person removed')
    onBack()
  }

  return (
    <section className="person-screen">
      <header className="screen-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back">
          ←
        </button>
        <div className="head-person">
          <span className={`avatar sm tone-${avatarTone(person.name)}`}>{initials(person.name)}</span>
          {editingName ? (
            <input
              className="name-edit"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveName()
                if (e.key === 'Escape') setEditingName(false)
              }}
              autoFocus
              maxLength={80}
              aria-label="Person name"
            />
          ) : (
            <button
              type="button"
              className="name-btn"
              onClick={() => {
                setNameDraft(person.name)
                setEditingName(true)
              }}
            >
              <h1>{person.name}</h1>
            </button>
          )}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Delete person"
          onClick={() => setConfirmPerson(true)}
        >
          ×
        </button>
      </header>

      <div className="seg tabs" role="tablist" aria-label="Side">
        <button
          type="button"
          role="tab"
          id="person-tab-owe"
          aria-controls="person-panel"
          aria-selected={direction === 'i_owe'}
          className={direction === 'i_owe' ? 'on owe' : ''}
          onClick={() => {
            onDirection('i_owe')
            setConfirmPay(false)
          }}
        >
          Payable
        </button>
        <button
          type="button"
          role="tab"
          id="person-tab-owed"
          aria-controls="person-panel"
          aria-selected={direction === 'they_owe'}
          className={direction === 'they_owe' ? 'on owed' : ''}
          onClick={() => {
            onDirection('they_owe')
            setConfirmPay(false)
          }}
        >
          Receivable
        </button>
      </div>

      <div id="person-panel" role="tabpanel" className={`balance-hero ${direction}`}>
        <p>{direction === 'i_owe' ? 'Payable' : 'Receivable'}</p>
        <strong>
          {remaining < 0 ? '−' : ''}
          {formatMoney(Math.abs(remaining), currency)}
        </strong>
        {remaining === 0 && <span className="chip">Settled</span>}
        {remaining < 0 && <span className="chip">Overpaid</span>}
        {other !== 0 && (
          <p className="net-line">
            Other side: {formatMoney(Math.abs(other), currency)}
            {other < 0 ? ' overpaid' : ''}
          </p>
        )}
        {net !== 0 && remaining !== 0 && other !== 0 && (
          <p className="net-line">
            Net: {net > 0 ? 'payable' : 'receivable'} {formatMoney(Math.abs(net), currency)}
          </p>
        )}
      </div>

      {remaining > 0 && (
        <div className="pay-row">
          {!confirmPay ? (
            <button type="button" className="ghost" onClick={() => {
              setPayDraft(minorToInput(remaining))
              setConfirmPay(true)
            }}>
              Record payment
            </button>
          ) : (
            <div className="confirm-pay">
              <input
                className="pay-input"
                inputMode="decimal"
                value={payDraft}
                aria-label="Payment amount"
                onChange={(e) => setPayDraft(e.target.value)}
              />
              <button type="button" className={`primary ${direction}`} onClick={doPay}>
                Save payment
              </button>
            </div>
          )}
        </div>
      )}

      {confirmPerson && (
        <div className="confirm-pay" style={{ marginBottom: 16 }}>
          <button type="button" className="ghost" onClick={() => setConfirmPerson(false)}>
            Cancel
          </button>
          <button type="button" className="primary danger" onClick={removePerson}>
            Delete {person.name}
          </button>
        </div>
      )}

      <h2 className="section-label">History</h2>
      {txs.length === 0 ? (
        <p className="empty-inline">No entries on this side.</p>
      ) : (
        <ul className="history">
          {txs.map((tx) => (
            <li key={tx.id} className={tx.kind}>
              <button type="button" className="hist-main" onClick={() => onEdit(tx)}>
                <strong>
                  {tx.kind === 'debt'
                    ? direction === 'i_owe'
                      ? 'Payable'
                      : 'Receivable'
                    : direction === 'i_owe'
                      ? 'Payment'
                      : 'Received'}
                </strong>
                {tx.reason ? <span className="reason">{tx.reason}</span> : null}
                <time>
                  {formatDate(tx.date)}
                  {tx.dueDate ? ` · due ${formatDate(tx.dueDate)}` : ''}
                </time>
              </button>
              <span className="hist-amt">
                {tx.kind === 'payment' ? '−' : '+'}
                {formatMoney(tx.amount, currency)}
              </span>
              {confirmTx === tx.id ? (
                <button
                  type="button"
                  className="icon-btn sm danger"
                  aria-label="Confirm delete"
                  onClick={() => {
                    const result = deleteTx(tx.id)
                    if (!result.ok) {
                      onError(result.error)
                      return
                    }
                    tap()
                    setConfirmTx(null)
                    onDeleted('Entry removed')
                  }}
                >
                  ✓
                </button>
              ) : (
                <button
                  type="button"
                  className="icon-btn sm"
                  aria-label="Delete entry"
                  onClick={() => setConfirmTx(tx.id)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <button type="button" className={`fab text ${direction}`} onClick={onAdd}>
        + Add
      </button>
    </section>
  )
}
