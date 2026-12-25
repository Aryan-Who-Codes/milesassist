import type { Heatmap, Plan, Route } from '../api/types'
import { clockAt } from './clock'
import { RISK_BY_KEY } from './risk'
import { HeatmapTimeline, UNKNOWN } from './timeline'

const HOUR_MS = 3_600_000
const MAX_AHEAD_MS = 13 * 24 * HOUR_MS // the same as the calendar

export interface BetterDeparture {
  hoursLater: number
  departure: string // clock time at the origin, like in PlanRequest
  route: Route
  worst: number // risk level
}

export interface GoodDeparture {
  route: Route
  until: string | null // the last start that stays Low, null when an hour later is already worse
  next: number | null // the risk level after that, null when the forecast map ends first
}

/**
 * Tells the worst risk on a route for a later start. The heatmap already has every hour of the next two days for the squares
 * the routes run through, so this needs no request. It is an estimate: planning again gives the exact rating.
 */
function laterStarts(plan: Plan, heatmap: Heatmap) {
  const timeline = new HeatmapTimeline(heatmap)
  const square = (lat: number, lon: number) => `${Math.floor(lat / heatmap.cell_degrees)} ${Math.floor(lon / heatmap.cell_degrees)}`
  const cellAt = new Map(heatmap.cells.map(({ lat, lon }, cell) => [square(lat, lon), cell]))
  const departure = Date.parse(plan.departure_utc)
  return {
    clock: (later: number) => clockAt(new Date(departure + later * HOUR_MS), plan.origin.timezone),
    canPlan: (later: number) => departure + later * HOUR_MS <= Date.parse(plan.generated_at) + MAX_AHEAD_MS,
    /** null when part of the road has no forecast that late */
    worst(route: Route, later: number): number | null {
      let worst = 0
      for (const checkpoint of route.checkpoints) {
        const cell = cellAt.get(square(checkpoint.lat, checkpoint.lon))
        const hour = later + Math.round((Date.parse(checkpoint.eta_utc) - departure) / HOUR_MS)
        if (cell === undefined || hour > heatmap.hours) return null
        const there = timeline.get(cell, hour)
        if (there === UNKNOWN) return null
        worst = Math.max(worst, there)
      }
      return worst
    },
  }
}

/** The first later hour with less weather risk than now, if there is one. */
export function betterDeparture(plan: Plan): BetterDeparture | null {
  const { heatmap, routes } = plan
  const now = RISK_BY_KEY[routes[0].worst_risk].level
  if (!heatmap || now === 0) return null
  const starts = laterStarts(plan, heatmap)
  // With the same risk the faster route wins, like in the ranking.
  const fastestFirst = [...routes].sort((a, b) => a.duration_seconds - b.duration_seconds)
  let best: BetterDeparture | null = null
  for (let later = 1; later <= heatmap.hours && starts.canPlan(later); later++) {
    for (const route of fastestFirst) {
      const worst = starts.worst(route, later)
      if (worst !== null && worst < (best?.worst ?? now)) best = { hoursLater: later, departure: starts.clock(later), route, worst }
    }
  }
  return best
}

/** When the recommended route is Low the whole way: how long the driver can wait before that changes. */
export function goodDeparture(plan: Plan): GoodDeparture | null {
  const { heatmap, routes } = plan
  const [route] = routes
  if (!heatmap || route.worst_risk !== 'low') return null
  const starts = laterStarts(plan, heatmap)
  let last = 0
  let next = starts.worst(route, 1)
  while (next === 0) {
    last++
    next = starts.worst(route, last + 1)
  }
  if (!last && next === null) return null // nothing is known about later
  return { route, until: last ? starts.clock(last) : null, next }
}
