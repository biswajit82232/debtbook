import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])'

type Props = {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  labelledBy?: string
}

export function Sheet({ open, title, onClose, children, labelledBy }: Props) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const lastFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    lastFocus.current = document.activeElement as HTMLElement | null
    const node = sheetRef.current
    const vv = window.visualViewport
    const syncPad = () => {
      if (!node || !vv) return
      const covered = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      node.style.setProperty('--kb', `${covered}px`)
    }
    syncPad()
    vv?.addEventListener('resize', syncPad)
    vv?.addEventListener('scroll', syncPad)
    return () => {
      vv?.removeEventListener('resize', syncPad)
      vv?.removeEventListener('scroll', syncPad)
      lastFocus.current?.focus?.()
    }
  }, [open])

  if (!open) return null

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab' || !sheetRef.current) return
    const items = [...sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => !el.hasAttribute('disabled') && el.tabIndex !== -1,
    )
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="overlay" onClick={onClose} role="presentation">
      <div
        ref={sheetRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? 'sheet-title'}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-handle" onClick={onClose} />
        <header className="sheet-head">
          <h2 id={labelledBy ?? 'sheet-title'}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}
