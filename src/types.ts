export type Direction = 'i_owe' | 'they_owe'
export type Kind = 'debt' | 'payment'

export type Person = {
  id: string
  name: string
}

export type Tx = {
  id: string
  personId: string
  date: string
  amount: number
  reason?: string
  direction: Direction
  kind: Kind
  createdAt: string
}

export type DebtbookData = {
  version: 1
  people: Person[]
  txs: Tx[]
}

export type PersonRow = {
  person: Person
  remaining: number
  lastDate: string | null
  txCount: number
}

export type ToastState = {
  message: string
  onUndo?: () => void
}
