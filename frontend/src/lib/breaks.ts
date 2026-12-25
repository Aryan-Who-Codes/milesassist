import type { Route } from '../api/types'
import { mileAt } from './geo'

// US rules for one rested driver (49 CFR 395.3): 30 minutes off after 8 hours of driving, 10 hours off after 11.
const HOUR_S = 3600
const BREAK_AFTER_S = 8 * HOUR_S
const REST_AFTER_S = 11 * HOUR_S

export interface Stop {
  kind: 'break' | 'rest' // 30 minutes or 10 hours
  mile: number // at the latest
}

export interface Breaks {
  stops: Stop[]
  rests: number
  arrival: string // UTC, with all of them
}

/** The stops a driver has to make on this route, or null when the drive is short enough to need none. */
export function requiredBreaks(route: Route): Breaks | null {
  const { duration_seconds: drive, arrival_utc } = route
  if (drive <= BREAK_AFTER_S) return null
  const arrival = Date.parse(arrival_utc)
  const stops: Stop[] = []
  let stopped = 0
  const stop = (kind: Stop['kind'], driven: number, lasts: number) => {
    stops.push({ kind, mile: mileAt(route, arrival - (drive - driven) * 1000) })
    stopped += lasts
  }
  for (let shift = 0; shift < drive; shift += REST_AFTER_S) {
    if (drive - shift > BREAK_AFTER_S) stop('break', shift + BREAK_AFTER_S, 0.5 * HOUR_S)
    if (drive - shift > REST_AFTER_S) stop('rest', shift + REST_AFTER_S, 10 * HOUR_S)
  }
  return { stops, rests: stops.filter(({ kind }) => kind === 'rest').length, arrival: new Date(arrival + stopped * 1000).toISOString() }
}
