export type Direction = 'i_owe' | 'they_owe'
export type Kind = 'debt' | 'payment'
export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP'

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
  dueDate?: string
}

export type Settings = {
  currency: Currency
  hideSettled: boolean
  notifyOverdue: boolean
  pinHash?: string
  pinSalt?: string
}

export type DebtbookData = {
  version: 2
  people: Person[]
  txs: Tx[]
  settings: Settings
}

export type PersonRow = {
  person: Person
  remaining: number
  otherRemaining: number
  lastDate: string | null
  txCount: number
  overdue: boolean
}

export type ToastState = {
  message: string
  onUndo?: () => void
}

export type AddTxInput = {
  personName: string
  personId?: string
  amount: number
  date: string
  reason?: string
  direction: Direction
  kind: Kind
  dueDate?: string
}

export type EditTxInput = {
  id: string
  amount: number
  date: string
  reason?: string
  direction: Direction
  kind: Kind
  dueDate?: string
}
