import { useState } from 'react'
import { avatarTone, formatMoney, initials, netYouOwe, personIsOverdue, remainingOf, todayISO } from '../lib'
import { useDebtbook } from '../store'
import type { Direction, Person } from '../types'

type Props = {
  onBack: () => void
  onOpenPerson: (id: string, direction: Direction) => void
}

type Party = {
  person: Person
  youOwe: number
  theyOwe: number
  net: number
  overdue: boolean
}

export function PartyPage({ onBack, onOpenPerson }: Props) {
  const { data } = useDebtbook()
  const [query, setQuery] = useState('')
  const today = todayISO()
  const q = query.trim().toLowerCase()
  const parties: Party[] = data.people
    .map((person) => {
      const youOwe = remainingOf(data, person.id, 'i_owe')
      const theyOwe = remainingOf(data, person.id, 'they_owe')
      return {
        person,
        youOwe,
        theyOwe,
        net: netYouOwe(data, person.id),
        overdue: personIsOverdue(data, person.id, 'i_owe', today) || personIsOverdue(data, person.id, 'they_owe', today),
      }
    })
    .filter((party) => {
      if (data.settings.hideSettled && party.youOwe <= 0 && party.theyOwe <= 0) return false
      if (q && !party.person.name.toLowerCase().includes(q)) return false
      return true
    })
    .sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1
      const aOpen = Math.max(a.youOwe, 0) + Math.max(a.theyOwe, 0)
      const bOpen = Math.max(b.youOwe, 0) + Math.max(b.theyOwe, 0)
      if (aOpen !== bOpen) return bOpen - aOpen
      return a.person.name.localeCompare(b.person.name)
    })

  return (
    <section className="home">
      <header className="screen-head">
        <button type="button" className="icon-btn" onClick={onBack} aria-label="Back">
          ←
        </button>
        <div className="head-person">
          <h1>Parties</h1>
        </div>
        <span />
      </header>

      {data.people.length > 0 && (
        <label className="field search">
          <span className="sr-only">Search parties</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search parties"
            autoComplete="off"
          />
        </label>
      )}

      {data.people.length === 0 ? (
        <div className="empty">
          <p>No parties yet</p>
          <span>Everyone you add on the home screen shows up here, with both sides of the book.</span>
        </div>
      ) : parties.length === 0 ? (
        <div className="empty">
          <p>No matches</p>
          <span>{query ? 'Try another name.' : 'Settled parties are hidden in Settings.'}</span>
        </div>
      ) : (
        <div className="list">
          <p className="section-label">
            {parties.length} {parties.length === 1 ? 'party' : 'parties'}
          </p>
          {parties.map((party) => {
            const settled = party.youOwe <= 0 && party.theyOwe <= 0
            const offset = party.youOwe > 0 && party.theyOwe > 0 && party.net === 0
            const direction: Direction = party.theyOwe > party.youOwe ? 'they_owe' : 'i_owe'
            const shown = offset ? party.youOwe : Math.abs(party.net)
            const detail = settled
              ? 'Settled'
              : [
                  party.youOwe > 0 ? `Payable ${formatMoney(party.youOwe, data.settings.currency)}` : '',
                  party.theyOwe > 0 ? `Receivable ${formatMoney(party.theyOwe, data.settings.currency)}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
            return (
              <button
                key={party.person.id}
                type="button"
                className={`person-card ${settled ? 'settled' : ''}`}
                onClick={() => onOpenPerson(party.person.id, direction)}
              >
                <span className={`avatar tone-${avatarTone(party.person.name)}`} aria-hidden>
                  {initials(party.person.name)}
                </span>
                <span className="person-meta">
                  <span className="person-name">
                    {party.person.name}
                    {party.overdue ? <span className="overdue-dot">Overdue</span> : null}
                  </span>
                  <span className="person-sub">{detail}</span>
                </span>
                <span className={`person-amt ${offset || settled ? '' : party.net > 0 ? 'i_owe' : 'they_owe'}`}>
                  {formatMoney(settled ? 0 : shown, data.settings.currency)}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
