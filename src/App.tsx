import { useEffect, useState } from 'react'
import { AddSheet } from './components/AddSheet'
import { Home } from './components/Home'
import { InstallPrompt } from './components/InstallPrompt'
import { PersonSheet } from './components/PersonSheet'
import { Toast } from './components/Toast'
import { DebtbookProvider, useDebtbook } from './store'
import type { Direction, ToastState } from './types'

function Shell() {
  const { undo } = useDebtbook()
  const [direction, setDirection] = useState<Direction>('i_owe')
  const [personId, setPersonId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(t)
  }, [toast])

  const showToast = (next: ToastState) => setToast(next)

  return (
    <div className="app">
      <InstallPrompt />
      {personId ? (
        <PersonSheet
          personId={personId}
          direction={direction}
          onBack={() => setPersonId(null)}
          onAdd={() => setAddOpen(true)}
          onPaid={() =>
            showToast({
              message: 'Paid in full',
              onUndo: () => undo(),
            })
          }
          onDeleted={() =>
            showToast({
              message: 'Entry removed',
              onUndo: () => undo(),
            })
          }
          onError={(message) => showToast({ message })}
        />
      ) : (
        <Home
          direction={direction}
          onDirection={setDirection}
          onOpenPerson={setPersonId}
          onAdd={() => setAddOpen(true)}
        />
      )}

      <AddSheet
        open={addOpen}
        direction={direction}
        personId={personId ?? undefined}
        onClose={() => setAddOpen(false)}
        onSaved={({ clamped, direction: nextDir }) => {
          setDirection(nextDir)
          showToast({
            message: clamped ? 'Saved — amount adjusted to remaining' : 'Saved',
            onUndo: () => undo(),
          })
        }}
        onError={(message) => showToast({ message })}
      />

      {toast && (
        <Toast
          message={toast.message}
          onUndo={toast.onUndo}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  )
}

export default function App() {
  return (
    <DebtbookProvider>
      <Shell />
    </DebtbookProvider>
  )
}
