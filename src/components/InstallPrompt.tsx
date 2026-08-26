import { useEffect, useState } from 'react'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISS_KEY = 'debtbook.installDismissedAt'
const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  )
}

function isIos() {
  const ua = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(ua)) return true
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

function dismissedRecently() {
  const at = Number(localStorage.getItem(DISMISS_KEY) || 0)
  return Number.isFinite(at) && at > 0 && Date.now() - at < TWO_WEEKS
}

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [iosHint] = useState(() => !isStandalone() && !dismissedRecently() && isIos())
  const [hidden, setHidden] = useState(() => isStandalone() || dismissedRecently() || !isIos())

  useEffect(() => {
    if (isStandalone() || dismissedRecently() || isIos()) return

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
      setHidden(false)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (hidden) return null

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
    setHidden(true)
  }

  const install = async () => {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    setDeferred(null)
    setHidden(true)
  }

  return (
    <div className="install-banner">
      <p>{iosHint ? 'Add to Home Screen from Share for the full app.' : 'Install Debtbook on this phone.'}</p>
      <div>
        {deferred && (
          <button type="button" className="install-go" onClick={() => void install()}>
            Install
          </button>
        )}
        <button type="button" className="install-skip" onClick={dismiss}>
          Not now
        </button>
      </div>
    </div>
  )
}
