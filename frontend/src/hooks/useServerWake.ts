import { useEffect, useState } from 'react'
import { pingServer } from '../api/client'

export type WakeState = 'checking' | 'waking' | 'ready' | 'unreachable'

const SHOW_BANNER_AFTER_MS = 2500
const PING_TIMEOUT_MS = 8000
const RETRY_EVERY_MS = 3000
const GIVE_UP_AFTER_MS = 120_000

/** Pings the free server on page load, so it is awake by the time the form is filled in. */
export function useServerWake(): WakeState {
  const [state, setState] = useState<WakeState>('checking')

  useEffect(() => {
    let cancelled = false
    const update = (next: WakeState) => !cancelled && setState(next)
    const startedAt = Date.now()
    const slow = setTimeout(() => update('waking'), SHOW_BANNER_AFTER_MS)

    async function poll() {
      while (!cancelled) {
        try {
          await pingServer(PING_TIMEOUT_MS)
          clearTimeout(slow)
          return update('ready')
        } catch {
          if (Date.now() - startedAt > GIVE_UP_AFTER_MS) return update('unreachable')
          await new Promise((resolve) => setTimeout(resolve, RETRY_EVERY_MS))
        }
      }
    }
    void poll()
    return () => {
      cancelled = true
      clearTimeout(slow)
    }
  }, [])

  return state
}
