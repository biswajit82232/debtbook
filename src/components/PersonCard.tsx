import { avatarTone, formatDate, formatMoney, initials } from '../lib'
import type { Currency, Direction, PersonRow } from '../types'

type Props = {
  row: PersonRow
  direction: Direction
  currency: Currency
  onOpen: () => void
}

export function PersonCard({ row, direction, currency, onOpen }: Props) {
  const overpaid = row.remaining < 0
  const settled = row.remaining === 0
  const other = row.otherRemaining
  return (
    <button
      type="button"
      className={`person-card ${settled ? 'settled' : ''}`}
      onClick={onOpen}
    >
      <span className={`avatar tone-${avatarTone(row.person.name)}`} aria-hidden>
        {initials(row.person.name)}
      </span>
      <span className="person-meta">
        <span className="person-name">
          {row.person.name}
          {row.overdue ? <span className="overdue-dot">Overdue</span> : null}
        </span>
        <span className="person-sub">
          {row.lastDate ? formatDate(row.lastDate) : 'No date'}
          {settled ? ' · Settled' : ''}
          {overpaid ? ' · Overpaid' : ''}
          {other > 0
            ? ` · ${direction === 'i_owe' ? 'receivable' : 'payable'} ${formatMoney(other, currency)}`
            : ''}
        </span>
      </span>
      <span className={`person-amt ${direction} ${overpaid ? 'credit' : ''}`}>
        {settled ? formatMoney(0, currency) : formatMoney(Math.abs(row.remaining), currency)}
      </span>
    </button>
  )
}
