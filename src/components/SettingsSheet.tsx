import { useRef, useState, type FormEvent } from 'react'
import { currencySymbol } from '../lib'
import { useDebtbook } from '../store'
import type { Currency } from '../types'
import { Sheet } from './Sheet'

function formatSynced(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })
}

function KeptBook({ onToast }: { onToast: (message: string) => void }) {
  const { keptLocal, restoreKeptLocal, discardKeptLocal } = useDebtbook()
  if (!keptLocal) return null
  return (
    <div className="pin-form">
      <p className="hint">A book from this phone was set aside so it would not mix with the cloud account.</p>
      <button
        type="button"
        className="ghost"
        onClick={() => {
          const result = restoreKeptLocal()
          if (!result.ok) {
            onToast(result.error)
            return
          }
          onToast('Phone book restored')
        }}
      >
        Bring that book back
      </button>
      <button
        type="button"
        className="ghost"
        onClick={() => {
          discardKeptLocal()
          onToast('Set-aside book discarded')
        }}
      >
        Discard it
      </button>
    </div>
  )
}

function CloudSync({ onToast }: { onToast: (message: string) => void }) {
  const { cloudConfigured, cloudStatus, cloudError, accountEmail, lastSyncedAt, signIn, signUp, signOut, syncNow } =
    useDebtbook()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  if (!cloudConfigured) {
    return (
      <p className="hint">
        Cloud sync needs <strong>VITE_SUPABASE_URL</strong> and <strong>VITE_SUPABASE_ANON_KEY</strong> on Vercel.
      </p>
    )
  }

  if (accountEmail) {
    const status =
      cloudStatus === 'syncing'
        ? 'Syncing…'
        : cloudStatus === 'saved' && lastSyncedAt
          ? `Saved ${formatSynced(lastSyncedAt)}`
          : cloudStatus === 'error'
            ? 'Not saved to the cloud'
            : 'Signed in'
    return (
      <div className="pin-form">
        <p className="field-label">Cloud sync</p>
        <p className="hint">
          <strong>{accountEmail}</strong> · {status}
        </p>
        {cloudError ? <p className="form-error">{cloudError}</p> : null}
        <p className="hint">This phone keeps a copy and still works offline. Open the app online to merge changes.</p>
        <button type="button" className="ghost" onClick={syncNow}>
          Sync now
        </button>
        <button
          type="button"
          className="ghost"
          onClick={() => {
            void signOut()
            onToast('Signed out. This phone still has its copy.')
          }}
        >
          Sign out
        </button>
      </div>
    )
  }

  const submit = async (mode: 'in' | 'up') => {
    setBusy(true)
    const result = mode === 'in' ? await signIn(email, password) : await signUp(email, password)
    setBusy(false)
    if (!result.ok) {
      onToast(result.error)
      return
    }
    const confirm = 'confirm' in result && result.confirm
    if (confirm) onToast('Confirm the email, then sign in')
    else onToast(mode === 'up' ? 'Account created' : 'Signed in')
    if (!confirm) setPassword('')
  }

  return (
    <form
      className="pin-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit('in')
      }}
    >
      <p className="field-label">Cloud sync</p>
      <p className="hint">Sign in to keep this book in Supabase and merge it across phones.</p>
      <label className="field">
        <span>Email</span>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email"
          autoComplete="email"
          inputMode="email"
        />
      </label>
      <label className="field">
        <span>Password <em>at least 6 characters</em></span>
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          autoComplete="current-password"
        />
      </label>
      <button type="submit" className="ghost" disabled={busy || password.length < 6}>
        Sign in
      </button>
      <button type="button" className="ghost" disabled={busy || password.length < 6} onClick={() => void submit('up')}>
        Create account
      </button>
    </form>
  )
}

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
      <CloudSync onToast={onToast} />
      <KeptBook onToast={onToast} />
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
