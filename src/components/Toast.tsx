type Props = {
  message: string
  onUndo?: () => void
  onClose: () => void
}

export function Toast({ message, onUndo, onClose }: Props) {
  return (
    <div className="toast" role="status">
      <span>{message}</span>
      {onUndo ? (
        <button
          type="button"
          onClick={() => {
            onUndo()
            onClose()
          }}
        >
          Undo
        </button>
      ) : (
        <button type="button" onClick={onClose} aria-label="Dismiss">
          ✕
        </button>
      )}
    </div>
  )
}
