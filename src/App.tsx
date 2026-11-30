import { useEffect, useState } from 'react'
import { AddSheet } from './components/AddSheet'
import { Home } from './components/Home'
import { InstallPrompt } from './components/InstallPrompt'
import { LockScreen } from './components/LockScreen'
import { PartyPage } from './components/PartyPage'
import { PersonSheet } from './components/PersonSheet'
import { SettingsSheet } from './components/SettingsSheet'
import { Toast } from './components/Toast'
import { UpdateBanner } from './components/UpdateBanner'
import { DebtbookProvider, useDebtbook } from './store'
import type { Direction, ToastState, Tx } from './types'

function PersistBanner() {
  const { persistBlocked, persistError, startFresh, dismissPersistError } = useDebtbook()
  if (persistBlocked) {
    return (
      <div className="persist-banner">
        <p>Could not read the saved ledger. Nothing was overwritten.</p>
        <button type="button" onClick={startFresh}>
          Start fresh
        </button>
      </div>
    )
  }
  if (!persistError) return null
  return (
    <div className="persist-banner">
      <p>{persistError}</p>
      <button type="button" onClick={dismissPersistError}>
        Dismiss
      </button>
    </div>
  )
}

function Shell() {
  const { undo, data, locked } = useDebtbook()
  const [direction, setDirection] = useState<Direction>('i_owe')
  const [personId, setPersonId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [partiesOpen, setPartiesOpen] = useState(false)
  const [editing, setEditing] = useState<Tx | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const openPersonId = personId && data.people.some((p) => p.id === personId) ? personId : null

  useEffect(() => {
    if (!toast) return
    const t = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(t)
  }, [toast])

  const showToast = (next: ToastState) => setToast(next)
  const withUndo = (message: string) =>
    showToast({
      message,
      onUndo: () => {
        undo()
      },
    })

  if (locked) return <LockScreen />

  return (
    <div className="app">
      <UpdateBanner />
      <PersistBanner />
      <InstallPrompt />
      {openPersonId ? (
        <PersonSheet
          personId={openPersonId}
          direction={direction}
          onBack={() => setPersonId(null)}
          onAdd={() => {
            setEditing(null)
            setAddOpen(true)
          }}
          onEdit={(tx) => {
            setEditing(tx)
            setAddOpen(true)
          }}
          onPaid={(message) => withUndo(message)}
          onDeleted={(message) => withUndo(message)}
          onError={(message) => showToast({ message })}
          onDirection={setDirection}
        />
      ) : partiesOpen ? (
        <PartyPage
          onBack={() => setPartiesOpen(false)}
          onOpenPerson={(id, nextDirection) => {
            setDirection(nextDirection)
            setPersonId(id)
          }}
        />
      ) : (
        <Home
          direction={direction}
          onDirection={setDirection}
          onOpenPerson={setPersonId}
          onAdd={() => {
            setEditing(null)
            setAddOpen(true)
          }}
          onSettings={() => setSettingsOpen(true)}
          onParties={() => setPartiesOpen(true)}
        />
      )}

      <AddSheet
        open={addOpen}
        direction={direction}
        personId={openPersonId ?? undefined}
        editing={editing}
        onClose={() => {
          setAddOpen(false)
          setEditing(null)
        }}
        onSaved={({ clamped, direction: nextDir, edited }) => {
          setDirection(nextDir)
          withUndo(
            edited
              ? clamped
                ? 'Updated — amount adjusted to remaining'
                : 'Updated'
              : clamped
                ? 'Saved — amount adjusted to remaining'
                : 'Saved',
          )
        }}
        onError={(message) => showToast({ message })}
      />

      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onToast={(message, undoable) => (undoable ? withUndo(message) : showToast({ message }))}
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
