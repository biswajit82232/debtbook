import { initials, avatarTone, formatMoney, formatDate } from '../lib'
import type { Direction, PersonRow } from '../types'

type Props = {
  row: PersonRow
  direction: Direction
  onOpen: () => void
}

export function PersonCard({ row, direction, onOpen }: Props) {
  const settled = row.remaining <= 0
  return (
    <button
      type="button"
      className={`person-card tone-${avatarTone(row.person.name)} ${settled ? 'settled' : ''}`}
      onClick={onOpen}
    >
      <span className="avatar" aria-hidden>
        {initials(row.person.name)}
      </span>
      <span className="person-meta">
        <span className="person-name">{row.person.name}</span>
        <span className="person-sub">
          {row.lastDate ? formatDate(row.lastDate) : 'No date'}
          {settled ? ' · Settled' : ''}
        </span>
      </span>
      <span className={`person-amt ${direction}`}>
        {settled ? '₹0' : formatMoney(row.remaining)}
      </span>
    </button>
  )
}
