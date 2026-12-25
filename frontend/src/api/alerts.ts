import type { Checkpoint, Route } from './types'

const URL = 'https://api.weather.gov/alerts/active?point='
const MAX_PLACES = 12 // enough for a warning, which covers whole counties
const TIMEOUT_MS = 10_000

/** An official warning on the road, from the first to the last place where the truck would meet it. */
export interface RoadAlert {
  event: string // "High Wind Warning"
  fromMile: number
  toMile: number
  ends: string
}

interface AlertProperties {
  event: string
  severity: string
  status: string
  messageType: string
  onset: string | null
  effective: string
  ends: string | null
  expires: string
}

/** At most MAX_PLACES checkpoints, evenly spread, with the first and the last. */
function placesOn({ checkpoints }: Route): Checkpoint[] {
  const count = Math.min(MAX_PLACES, checkpoints.length)
  return Array.from({ length: count }, (_, i) => checkpoints[Math.round((i * (checkpoints.length - 1)) / Math.max(1, count - 1))])
}

async function alertsAt({ lat, lon }: Checkpoint, signal?: AbortSignal): Promise<AlertProperties[]> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const response = await fetch(`${URL}${lat.toFixed(4)},${lon.toFixed(4)}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const { features } = (await response.json()) as { features: { properties: AlertProperties }[] }
  return features.map((feature) => feature.properties)
}

const isWarning = ({ event, severity, status, messageType }: AlertProperties) =>
  status === 'Actual' && messageType !== 'Cancel' && (event.endsWith('Warning') || severity === 'Severe' || severity === 'Extreme')

const isInForce = ({ onset, effective, ends, expires }: AlertProperties, when: number) =>
  Date.parse(onset ?? effective) <= when && when <= Date.parse(ends ?? expires)

/**
 * Warnings of the US National Weather Service that are in force where and when the truck passes. They are an extra: a place that
 * doesn't answer is left out, so finding none is no promise that there are none.
 */
export async function fetchRoadAlerts(route: Route, signal?: AbortSignal): Promise<RoadAlert[]> {
  const places = placesOn(route)
  const answers = await Promise.allSettled(places.map((place) => alertsAt(place, signal)))
  const found = new Map<string, RoadAlert>()
  answers.forEach((answer, i) => {
    if (answer.status === 'rejected') return
    const { mile, eta_utc } = places[i]
    for (const alert of answer.value) {
      if (!isWarning(alert) || !isInForce(alert, Date.parse(eta_utc))) continue
      const ends = alert.ends ?? alert.expires
      const known = found.get(alert.event)
      if (!known) found.set(alert.event, { event: alert.event, fromMile: mile, toMile: mile, ends })
      else {
        known.toMile = mile
        if (Date.parse(ends) > Date.parse(known.ends)) known.ends = ends
      }
    }
  })
  return [...found.values()]
}
