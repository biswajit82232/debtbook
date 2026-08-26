import { useState } from 'react'
import { balanceFor, formatDate, formatMoney, initials, avatarTone, tap, todayISO, txsForPerson } from '../lib'
import { useDebtbook } from '../store'
import type { Direction } from '../types'

type Props = {
  personId: string
  direction: Direction
  onBack: () => void
  onAdd: () => void
  onPaid: () => void
  onDeleted: () => void
  onError: (message: string) => void
}

export function PersonSheet({ personId, direction, onBack, onAdd, onPaid, onDeleted, onError }: Props) {
  const { data, payRemaining, deleteTx } = useDebtbook()
  const [confirmPay, setConfirmPay] = useState(false)
  const person = data.people.find((p) => p.id === personId)
  const remaining = person ? Math.max(0, balanceFor(data.txs, person.id, direction)) : 0
  const txs = person ? txsForPerson(data, person.id, direction) : []

  if (!person) return null

  const doPay = () => {
    const result = payRemaining(person.id, direction, todayISO())
    if (!result.ok) {
      onError(result.error)
      setConfirmPay(false)
      return
    }
    tap()
    setConfirmPay(false)
    onPaid()
  }

  return (
    <section className="person-screen">
      <header className="screen-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back">
          ←
        </button>
        <div className="head-person">
          <span className={`avatar sm tone-${avatarTone(person.name)}`}>{initials(person.name)}</span>
          <h1>{person.name}</h1>
        </div>
        <span className="head-spacer" />
      </header>

      <div className={`balance-hero ${direction}`}>
        <p>{direction === 'i_owe' ? 'You owe' : 'They owe you'}</p>
        <strong>{formatMoney(remaining)}</strong>
        {remaining <= 0 && <span className="chip">Settled</span>}
      </div>

      {remaining > 0 && (
        <div className="pay-row">
          {!confirmPay ? (
            <button type="button" className="ghost" onClick={() => setConfirmPay(true)}>
              Pay remaining
            </button>
          ) : (
            <div className="confirm-pay">
              <button type="button" className="ghost" onClick={() => setConfirmPay(false)}>
                Cancel
              </button>
              <button type="button" className={`primary ${direction}`} onClick={doPay}>
                Pay {formatMoney(remaining)}
              </button>
            </div>
          )}
        </div>
      )}

      <h2 className="section-label">History</h2>
      {txs.length === 0 ? (
        <p className="empty-inline">No entries yet.</p>
      ) : (
        <ul className="history">
          {txs.map((tx) => (
            <li key={tx.id} className={tx.kind}>
              <div>
                <strong>{tx.kind === 'debt' ? 'Debt' : 'Paid'}</strong>
                {tx.reason ? <span className="reason">{tx.reason}</span> : null}
                <time>{formatDate(tx.date)}</time>
              </div>
              <span className="hist-amt">
                {tx.kind === 'payment' ? '−' : '+'}
                {formatMoney(tx.amount)}
              </span>
              <button
                type="button"
                className="icon-btn sm"
                aria-label="Delete entry"
                onClick={() => {
                  deleteTx(tx.id)
                  tap()
                  onDeleted()
                }}
              >
                ×
              </button>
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
