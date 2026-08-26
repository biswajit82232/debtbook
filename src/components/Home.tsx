import { PersonCard } from './PersonCard'
import { formatMoney, peopleForDirection, totalOpen } from '../lib'
import { useDebtbook } from '../store'
import type { Direction } from '../types'

type Props = {
  direction: Direction
  onDirection: (d: Direction) => void
  onOpenPerson: (id: string) => void
  onAdd: () => void
}

export function Home({ direction, onDirection, onOpenPerson, onAdd }: Props) {
  const { data } = useDebtbook()
  const youOwe = totalOpen(data, 'i_owe')
  const theyOwe = totalOpen(data, 'they_owe')
  const rows = peopleForDirection(data, direction)
  const openCount = rows.filter((r) => r.remaining > 0).length

  return (
    <section className="home">
      <header className="home-head">
        <p className="eyebrow">Personal</p>
        <h1>Debtbook</h1>
      </header>

      <div className="totals">
        <button
          type="button"
          className={`total owe ${direction === 'i_owe' ? 'active' : ''}`}
          onClick={() => onDirection('i_owe')}
        >
          <span>You owe</span>
          <strong>{formatMoney(youOwe)}</strong>
        </button>
        <button
          type="button"
          className={`total owed ${direction === 'they_owe' ? 'active' : ''}`}
          onClick={() => onDirection('they_owe')}
        >
          <span>You’re owed</span>
          <strong>{formatMoney(theyOwe)}</strong>
        </button>
      </div>

      <div className="seg tabs" role="tablist" aria-label="Ledger">
        <button
          type="button"
          role="tab"
          aria-selected={direction === 'i_owe'}
          className={direction === 'i_owe' ? 'on owe' : ''}
          onClick={() => onDirection('i_owe')}
        >
          I owe
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={direction === 'they_owe'}
          className={direction === 'they_owe' ? 'on owed' : ''}
          onClick={() => onDirection('they_owe')}
        >
          They owe me
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <p>{direction === 'i_owe' ? 'Nobody you owe yet' : 'Nobody owes you yet'}</p>
          <span>Add a person, amount, and optional reason. Everything stays on this phone.</span>
          <button type="button" className={`primary ${direction}`} onClick={onAdd}>
            Add first entry
          </button>
        </div>
      ) : (
        <div className="list">
          <p className="section-label">
            {openCount} open · {rows.length} {rows.length === 1 ? 'person' : 'people'}
          </p>
          {rows.map((row) => (
            <PersonCard
              key={row.person.id}
              row={row}
              direction={direction}
              onOpen={() => onOpenPerson(row.person.id)}
            />
          ))}
        </div>
      )}

      {rows.length > 0 && (
        <button type="button" className={`fab ${direction}`} onClick={onAdd} aria-label="Add entry">
          +
        </button>
      )}
    </section>
  )
}
