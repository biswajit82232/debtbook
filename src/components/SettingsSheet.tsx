import { useRef, useState, type FormEvent } from 'react'
import { currencySymbol } from '../lib'
import { useDebtbook } from '../store'
import type { Currency } from '../types'
import { Sheet } from './Sheet'

const CURRENCIES: { id: Currency; label: string }[] = [
  { id: 'INR', label: 'INR' },
  { id: 'USD', label: 'USD' },
  { id: 'EUR', label: 'EUR' },
  { id: 'GBP', label: 'GBP' },
]

type Props = {
  open: boolean
  onClose: () => void
  onToast: (message: string, undo?: boolean) => void
}

export function SettingsSheet({ open, onClose, onToast }: Props) {
  const { data, patchSettings, exportBlob, importBlob, setPin, clearPin } = useDebtbook()
  const fileRef = useRef<HTMLInputElement>(null)
  const [pin, setPinValue] = useState('')
  const [busy, setBusy] = useState(false)

  const download = () => {
    const blob = new Blob([exportBlob()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `debtbook-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    onToast('Backup downloaded')
  }

  const onFile = async (file: File) => {
    const raw = await file.text()
    if (!window.confirm('Replace this ledger with the backup? You can undo once.')) return
    const result = importBlob(raw)
    if (!result.ok) {
      onToast(result.error)
      return
    }
    onToast('Backup restored', true)
    onClose()
  }

  const savePin = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const result = await setPin(pin)
    setBusy(false)
    if (!result.ok) {
      onToast(result.error)
      return
    }
    setPinValue('')
    onToast('PIN saved')
  }

  const removePin = async () => {
    const current = window.prompt('Enter the current PIN to remove it') ?? ''
    setBusy(true)
    const result = await clearPin(current)
    setBusy(false)
    if (!result.ok) {
      onToast(result.error)
      return
    }
    onToast('PIN removed')
  }

  const askNotify = async () => {
    if (!('Notification' in window)) {
      onToast('Notifications are not available here')
      return
    }
    const perm = await Notification.requestPermission()
    patchSettings({ notifyOverdue: perm === 'granted' })
    onToast(perm === 'granted' ? 'Overdue alerts on' : 'Notifications were not allowed')
  }

  return (
    <Sheet open={open} title="Settings" onClose={onClose}>
      <label className="toggle-row">
        <span>Hide settled people</span>
        <input
          type="checkbox"
          checked={data.settings.hideSettled}
          onChange={(e) => patchSettings({ hideSettled: e.target.checked })}
        />
      </label>

      <p className="field-label">Currency</p>
      <div className="seg four" role="radiogroup" aria-label="Currency">
        {CURRENCIES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={data.settings.currency === c.id ? 'on' : ''}
            onClick={() => patchSettings({ currency: c.id })}
          >
            {c.label}
          </button>
        ))}
      </div>
      <p className="hint">Amounts stay the same. Only the {currencySymbol(data.settings.currency)} display changes.</p>

      <div className="settings-actions">
        <button type="button" className="ghost" onClick={download}>
          Export backup
        </button>
        <button type="button" className="ghost" onClick={() => fileRef.current?.click()}>
          Import backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void onFile(file)
          }}
        />
      </div>

      <button type="button" className="ghost" onClick={() => void askNotify()}>
        {data.settings.notifyOverdue ? 'Overdue alerts on' : 'Notify when overdue'}
      </button>

      <form className="pin-form" onSubmit={(e) => void savePin(e)}>
        <label className="field">
          <span>App PIN <em>optional, 4–8 digits</em></span>
          <input
            value={pin}
            onChange={(e) => setPinValue(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric"
            autoComplete="off"
            placeholder={data.settings.pinHash ? 'Set a new PIN' : 'Lock with a PIN'}
            maxLength={8}
          />
        </label>
        <button type="submit" className="ghost" disabled={busy || pin.length < 4}>
          Save PIN
        </button>
        {data.settings.pinHash ? (
          <button type="button" className="ghost danger-text" disabled={busy} onClick={() => void removePin()}>
            Remove PIN
          </button>
        ) : null}
      </form>
    </Sheet>
  )
}
