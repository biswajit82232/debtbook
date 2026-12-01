import { useState, type FormEvent } from 'react'
import { useDebtbook } from '../store'
import { Logo } from './Logo'

export function LockScreen() {
  const { unlock } = useDebtbook()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const result = await unlock(pin)
    setBusy(false)
    if (!result.ok) setError(result.error)
  }

  return (
    <div className="lock-screen">
      <form className="lock-card" onSubmit={(e) => void submit(e)}>
        <Logo className="brand-mark lock-mark" />
        <p className="eyebrow">Debtbook</p>
        <h1>Enter PIN</h1>
        <label className="field">
          <span>PIN</span>
          <input
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, '').slice(0, 8))
              setError(null)
            }}
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            maxLength={8}
          />
        </label>
        {error ? <p className="form-error">{error}</p> : null}
        <button type="submit" className="primary they_owe" disabled={busy || pin.length < 4}>
          Unlock
        </button>
      </form>
    </div>
  )
}
