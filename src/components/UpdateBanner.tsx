import { useEffect, useRef, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'

export function UpdateBanner() {
  const [need, setNeed] = useState(false)
  const reload = useRef<((doReload?: boolean) => Promise<void>) | undefined>(undefined)

  useEffect(() => {
    reload.current = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeed(true)
      },
    })
  }, [])

  if (!need) return null

  return (
    <div className="install-banner">
      <p>A new version is ready.</p>
      <div>
        <button type="button" className="install-go" onClick={() => void reload.current?.(true)}>
          Reload
        </button>
        <button type="button" className="install-skip" onClick={() => setNeed(false)}>
          Later
        </button>
      </div>
    </div>
  )
}
