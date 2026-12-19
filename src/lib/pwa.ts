export interface ServiceWorkerHooks {
  onUpdate: (registration: ServiceWorkerRegistration) => void
  onOfflineReady: () => void
}

export const isDesktopRuntime = (): boolean =>
  typeof location !== 'undefined' &&
  (location.protocol === 'app:' || navigator.userAgent.toLowerCase().includes('electron'))

/**
 * Register the scoped service worker for builds served over http(s). The
 * desktop shell (app://) and dev server never register a worker.
 */
export const registerUncoverServiceWorker = async (
  hooks: ServiceWorkerHooks,
): Promise<(() => void) | null> => {
  if (!import.meta.env.PROD) return null
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null
  if (isDesktopRuntime()) return null
  if (location.protocol !== 'https:' && location.protocol !== 'http:') return null

  const base = document.baseURI
  const swUrl = new URL('sw.js', base).href
  const scopeUrl = new URL('./', base).href
  let disposed = false

  try {
    const registration = await navigator.serviceWorker.register(swUrl, { scope: scopeUrl })

    const notifyIfWaiting = () => {
      if (registration.waiting && navigator.serviceWorker.controller) hooks.onUpdate(registration)
    }
    const trackInstalling = (worker: ServiceWorker | null) => {
      if (!worker) return
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') notifyIfWaiting()
      })
    }

    registration.addEventListener('updatefound', () => trackInstalling(registration.installing))
    trackInstalling(registration.installing)
    notifyIfWaiting()

    const ready = await navigator.serviceWorker.ready
    if (disposed) return null
    if (ready.active && !sessionStorage.getItem('uncover-offline-ready-notified-v1')) {
      sessionStorage.setItem('uncover-offline-ready-notified-v1', '1')
      hooks.onOfflineReady()
    }

    // Check for a fresh worker at most once per page load; updates are also
    // picked up on the next navigation.
    void registration.update().catch(() => undefined)

    return () => {
      disposed = true
    }
  } catch {
    // Registration failure leaves the site fully usable online.
    return null
  }
}

/**
 * Activate a waiting worker, then reload exactly once when it takes control so
 * the page never mixes an old HTML shell with new hashed assets.
 */
export const applyWaitingUpdate = (registration: ServiceWorkerRegistration): void => {
  const waiting = registration.waiting
  if (!waiting) {
    location.reload()
    return
  }
  let reloaded = false
  const reloadOnce = () => {
    if (reloaded) return
    reloaded = true
    location.reload()
  }
  navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true })
  waiting.postMessage({ type: 'SKIP_WAITING' })
  window.setTimeout(reloadOnce, 1500)
}
