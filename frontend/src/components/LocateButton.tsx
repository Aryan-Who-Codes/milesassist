import { useState } from 'react'
import type { Place } from '../api/types'
import { browserZone } from '../lib/clock'
import { MY_LOCATION } from '../lib/tripLink'
import { Icon } from './Icon'

const LABELS = { idle: 'Use my location', locating: 'Locating…', failed: 'Location not available' }

export function LocateButton({ onFound }: { onFound: (place: Place) => void }) {
  const [state, setState] = useState<keyof typeof LABELS>('idle')
  if (!navigator.geolocation) return null // browsers hide it on pages without HTTPS

  function locate() {
    setState('locating')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setState('idle')
        onFound({ title: MY_LOCATION, lat: coords.latitude, lon: coords.longitude, timezone: browserZone() })
      },
      () => setState('failed'),
      { timeout: 10_000, maximumAge: 5 * 60_000 },
    )
  }

  return (
    <button
      type="button"
      onClick={locate}
      disabled={state === 'locating'}
      className="flex min-h-8 items-center gap-1.5 text-sm font-medium text-blue-800 underline-offset-2 hover:underline pointer-coarse:min-h-11"
    >
      <Icon name="locate" />
      <span aria-live="polite">{LABELS[state]}</span>
    </button>
  )
}
