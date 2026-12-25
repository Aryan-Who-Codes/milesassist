import type { Interval, Place, PlanRequest } from '../api/types'
import { clockAt } from './clock'

export const MAX_WEIGHT_LB = 200_000 // same limit as in backend/trips/serializers.py
const LATE_DEPARTURE_MS = 10 * 60_000 // the server allows this too (PAST_GRACE in planner.py)
const MAX_DAYS_AHEAD = 14 // a rough limit: the server knows exactly how far the forecast reaches

export interface TripFormValues {
  origin: Place | null
  destination: Place | null
  departure: string // clock time at the origin, "2026-12-26T08:00"
  load: string // as typed
  emptyWeight: string
  interval: Interval
}

export type TripFormErrors = Partial<Record<'origin' | 'destination' | 'departure' | 'load' | 'emptyWeight', string>>

const WHOLE_NUMBER = /^-?(\d+|\d{1,3}([, ]\d{3})+)$/

/**
 * "42,000", "42000", "42 000" and "42,000 lb" are all 42000. NaN for anything else. That includes "42.000" and
 * "4,2": read as 42 or 4.2 pounds they would quietly turn off the wind rules for heavy loads.
 */
export function parseWeight(text: string): number {
  const number = text.trim().replace(/\s*(lbs?\.?|pounds)$/i, '')
  return WHOLE_NUMBER.test(number) ? Number(number.replace(/[, ]/g, '')) : NaN
}

function weightError(text: string, name: string): string | undefined {
  const pounds = parseWeight(text)
  if (Number.isNaN(pounds)) return `The ${name} must be a whole number, like 42,000.`
  if (pounds < 0) return `The ${name} can't be negative.`
  if (pounds > MAX_WEIGHT_LB) return `The ${name} must be ${MAX_WEIGHT_LB.toLocaleString('en-US')} lb or less.`
}

function departureError(departure: string, timeZone: string, now: Date): string | undefined {
  if (!departure) return 'Choose a departure date and time.'
  if (departure < clockAt(new Date(now.getTime() - LATE_DEPARTURE_MS), timeZone)) {
    return 'That time has already passed at the origin.'
  }
  if (departure > clockAt(new Date(now.getTime() + MAX_DAYS_AHEAD * 86_400_000), timeZone)) {
    return 'The forecast does not reach that far. Choose a day in the next two weeks.'
  }
}

const samePlace = (a: Place, b: Place) => Math.abs(a.lat - b.lat) < 0.005 && Math.abs(a.lon - b.lon) < 0.005

export function validateTrip(trip: TripFormValues, timeZone: string, now: Date): TripFormErrors {
  const errors: TripFormErrors = {
    origin: trip.origin ? undefined : 'Pick the origin from the suggestions.',
    destination: trip.destination ? undefined : 'Pick the destination from the suggestions.',
    departure: departureError(trip.departure, timeZone, now),
    load: trip.load.trim() ? weightError(trip.load, 'load weight') : 'Enter the load weight, or 0 without cargo.',
    emptyWeight: trip.emptyWeight.trim() ? weightError(trip.emptyWeight, 'empty truck weight') : undefined,
  }
  if (trip.origin && trip.destination && samePlace(trip.origin, trip.destination)) {
    errors.destination = 'The destination is the same place as the origin.'
  }
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message))
}

/** The form's values as the API wants them. Only for values without errors. */
export function toPlanRequest({ origin, destination, departure, load, emptyWeight, interval }: TripFormValues): PlanRequest {
  const place = ({ title, lat, lon }: Place) => ({ label: title, lat, lon })
  return {
    origin: place(origin!),
    destination: place(destination!),
    departure,
    load_lb: parseWeight(load),
    empty_weight_lb: emptyWeight.trim() ? parseWeight(emptyWeight) : null,
    interval_miles: interval,
  }
}
