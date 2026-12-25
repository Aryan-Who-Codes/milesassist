import type { Route } from '../api/types'

// US rules for one rested driver (49 CFR 395.3): 30 minutes off after 8 hours of driving, 10 hours off after 11.
const HOUR_S = 3600
const BREAK_AFTER_S = 8 * HOUR_S
const REST_AFTER_S = 11 * HOUR_S

export interface Breaks {
  short: number // 30 minutes each
  rests: number // 10 hours each
  arrival: string // UTC, with all of them
}

/** The stops a driver has to make on this route, or null when the drive is short enough to need none. */
export function requiredBreaks({ duration_seconds: drive, arrival_utc }: Route): Breaks | null {
  if (drive <= BREAK_AFTER_S) return null
  const rests = Math.ceil(drive / REST_AFTER_S) - 1
  const lastShift = drive - rests * REST_AFTER_S
  const short = rests + (lastShift > BREAK_AFTER_S ? 1 : 0) // every full shift has one
  const stopped = short * 0.5 * HOUR_S + rests * 10 * HOUR_S
  return { short, rests, arrival: new Date(Date.parse(arrival_utc) + stopped * 1000).toISOString() }
}
