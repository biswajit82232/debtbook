import { useEffect, useState } from 'react'
import { PersonCard } from './PersonCard'
import { formatMoney, overdueCount, peopleForDirection, todayISO, totalOpen } from '../lib'
import { useDebtbook } from '../store'
import type { Direction } from '../types'

type Props = {
  direction: Direction
  onDirection: (d: Direction) => void
  onOpenPerson: (id: string) => void
  onAdd: () => void
  onSettings: () => void
  onParties: () => void
}

export function Home({ direction, onDirection, onOpenPerson, onAdd, onSettings, onParties }: Props) {
  const { data, cloudStatus, cloudError } = useDebtbook()
  const eyebrow =
    cloudStatus === 'saved' ? 'In the cloud' : cloudStatus === 'syncing' ? 'Syncing' : cloudStatus === 'error' ? 'Sync failed' : 'Personal'
  const [query, setQuery] = useState('')
  const youOwe = totalOpen(data, 'i_owe')
  const theyOwe = totalOpen(data, 'they_owe')
  const today = todayISO()
  const allRows = peopleForDirection(data, direction, today)
  const q = query.trim().toLowerCase()
  const rows = allRows.filter((row) => {
    if (data.settings.hideSettled && row.remaining === 0) return false
    if (q && !row.person.name.toLowerCase().includes(q)) return false
    return true
  })
  const openCount = rows.filter((r) => r.remaining > 0).length
  const overdue = overdueCount(data, today)

  useEffect(() => {
    if (!data.settings.notifyOverdue || overdue === 0 || !('Notification' in window)) return
    if (Notification.permission !== 'granted') return
    const key = 'debtbook.lastOverdueNotice'
    if (localStorage.getItem(key) === today) return
    try {
      new Notification('Debtbook', { body: `${overdue} overdue ${overdue === 1 ? 'person' : 'people'}` })
      localStorage.setItem(key, today)
    } catch {
      /* ignore */
    }
  }, [data.settings.notifyOverdue, overdue, today])

  return (
    <section className="home">
      <header className="home-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>Debtbook</h1>
        </div>
        <div className="head-actions">
          <button type="button" className="icon-btn" onClick={onParties} aria-label="Parties">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6.5 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM9 12.5c-2.8 0-5 1.46-5 3.5v.75c0 .41.34.75.75.75h8.5c.41 0 .75-.34.75-.75V16c0-2.04-2.2-3.5-5-3.5Zm6.5.5c-.46 0-.94.06-1.41.16 1.14.86 1.91 2.05 1.91 3.34v.75c0 .17-.02.33-.06.49h3.31c.41 0 .75-.34.75-.75V17c0-2.04-1.9-3.5-4.5-3.5Z"
              />
            </svg>
          </button>
          <button type="button" className="icon-btn" onClick={onSettings} aria-label="Settings">
            ⚙
          </button>
        </div>
      </header>

      {cloudStatus === 'error' && cloudError ? <p className="hint sync-error">{cloudError}</p> : null}

      <div className="totals">
        <button
          type="button"
          className={`total owe ${direction === 'i_owe' ? 'active' : ''}`}
          onClick={() => onDirection('i_owe')}
          aria-pressed={direction === 'i_owe'}
        >
          <span>You owe</span>
          <strong>{formatMoney(youOwe, data.settings.currency)}</strong>
        </button>
        <button
          type="button"
          className={`total owed ${direction === 'they_owe' ? 'active' : ''}`}
          onClick={() => onDirection('they_owe')}
          aria-pressed={direction === 'they_owe'}
        >
          <span>You’re owed</span>
          <strong>{formatMoney(theyOwe, data.settings.currency)}</strong>
        </button>
      </div>

      <div className="seg tabs" role="tablist" aria-label="Ledger">
        <button
          type="button"
          role="tab"
          id="tab-i-owe"
          aria-controls="ledger-panel"
          aria-selected={direction === 'i_owe'}
          className={direction === 'i_owe' ? 'on owe' : ''}
          onClick={() => onDirection('i_owe')}
        >
          I owe
        </button>
        <button
          type="button"
          role="tab"
          id="tab-they-owe"
          aria-controls="ledger-panel"
          aria-selected={direction === 'they_owe'}
          className={direction === 'they_owe' ? 'on owed' : ''}
          onClick={() => onDirection('they_owe')}
        >
          They owe me
        </button>
      </div>

      {allRows.length > 0 && (
        <label className="field search">
          <span className="sr-only">Search people</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people"
            autoComplete="off"
          />
        </label>
      )}

      <div id="ledger-panel" role="tabpanel" aria-labelledby={direction === 'i_owe' ? 'tab-i-owe' : 'tab-they-owe'}>
        {allRows.length === 0 ? (
          <div className="empty">
            <p>{direction === 'i_owe' ? 'Nobody you owe yet' : 'Nobody owes you yet'}</p>
            <span>Add a person, amount, and optional reason. Everything stays on this phone.</span>
            <button type="button" className={`primary ${direction}`} onClick={onAdd}>
              Add first entry
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="empty">
            <p>No matches</p>
            <span>{query ? 'Try another name.' : 'Settled people are hidden in Settings.'}</span>
          </div>
        ) : (
          <div className="list">
            <p className="section-label">
              {openCount} open · {rows.length} {rows.length === 1 ? 'person' : 'people'}
              {overdue > 0 ? ` · ${overdue} overdue` : ''}
            </p>
            {rows.map((row) => (
              <PersonCard
                key={row.person.id}
                row={row}
                direction={direction}
                currency={data.settings.currency}
                onOpen={() => onOpenPerson(row.person.id)}
              />
            ))}
          </div>
        )}
      </div>

      {allRows.length > 0 && (
        <button type="button" className={`fab ${direction}`} onClick={onAdd} aria-label="Add entry">
          +
        </button>
      )}
    </section>
  )
}
