import type { Heatmap, Plan, RiskKey, Route } from '../api/types'
import { clockAt } from './clock'
import { RISK_BY_KEY, RISK_LEVELS } from './risk'
import { HeatmapTimeline, UNKNOWN } from './timeline'

const HOUR_MS = 3_600_000
const MAX_AHEAD_MS = 13 * 24 * HOUR_MS // the same as the calendar

export interface BetterDeparture {
  hoursLater: number
  departure: string // clock time at the origin, like in PlanRequest
  route: Route
  worst: number // risk level
  miles: number // at that level
  now: { worst: number; miles: number } // of the plan on screen
}

export interface GoodDeparture {
  route: Route
  until: string | null // the last start that stays Low, null when an hour later is already worse
  next: number | null // the risk level after that, null when the forecast map ends first
}

type Miles = number[] // on the road at each risk level, from Low to No Travel

const worstOf = (miles: Miles) =>
  Math.max(
    0,
    miles.findLastIndex((m) => m > 0),
  )

/** Fewer miles at the worst level where the two really differ. A few miles are less than an estimate can tell. */
function isBetter(a: Miles, b: Miles, enough: number): boolean {
  for (let level = 4; level > 0; level--) {
    const less = b[level] - a[level]
    if (Math.abs(less) >= enough || (a[level] === 0) !== (b[level] === 0)) return less > 0
  }
  return false
}

/**
 * Tells the risk on a route for a later start. The heatmap already has every hour of the next two days for the squares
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
    miles(route: Route, later: number): Miles | null {
      const miles = [0, 0, 0, 0, 0]
      for (const checkpoint of route.checkpoints) {
        const cell = cellAt.get(square(checkpoint.lat, checkpoint.lon))
        const hour = later + Math.round((Date.parse(checkpoint.eta_utc) - departure) / HOUR_MS)
        if (cell === undefined || hour > heatmap.hours) return null
        const there = timeline.get(cell, hour)
        if (there === UNKNOWN) return null
        miles[there] += checkpoint.to_mile - checkpoint.from_mile
      }
      return miles
    },
  }
}

/**
 * The first later hour with clearly less weather risk than now, if there is one. The squares are coarser than the checkpoints, so
 * a later start has to beat both the ratings on screen and what the squares say about leaving now.
 */
export function betterDeparture(plan: Plan): BetterDeparture | null {
  const { heatmap, routes } = plan
  const [recommended] = routes
  if (!heatmap || recommended.worst_risk === 'low') return null
  const starts = laterStarts(plan, heatmap)
  const rated = RISK_LEVELS.map(({ key }: { key: RiskKey }) => recommended.miles_by_risk[key])
  const estimated = starts.miles(recommended, 0)
  const enough = Math.min(10, recommended.distance_miles / 10)
  let least = estimated && isBetter(estimated, rated, enough) ? estimated : rated
  // With the same risk the faster route wins, like in the ranking.
  const fastestFirst = [...routes].sort((a, b) => a.duration_seconds - b.duration_seconds)
  const worstNow = RISK_BY_KEY[recommended.worst_risk].level
  const now = { worst: worstNow, miles: rated[worstNow] }
  let best: BetterDeparture | null = null
  for (let later = 1; later <= heatmap.hours && starts.canPlan(later); later++) {
    for (const route of fastestFirst) {
      const miles = starts.miles(route, later)
      if (!miles || !isBetter(miles, least, enough)) continue
      least = miles
      const worst = worstOf(miles)
      best = { hoursLater: later, departure: starts.clock(later), route, worst, miles: miles[worst], now }
    }
  }
  return best
}

/**
 * The worst level on a route for every later start the forecast map covers, from now on. The first one is the rating on screen.
 * Empty when nothing changes, because then there is nothing to see.
 */
export function levelsByStart(plan: Plan, route: Route): number[] {
  if (!plan.heatmap) return []
  const starts = laterStarts(plan, plan.heatmap)
  const levels = [RISK_BY_KEY[route.worst_risk].level]
  for (let later = 1; later <= plan.heatmap.hours && starts.canPlan(later); later++) {
    const miles = starts.miles(route, later)
    if (!miles) break
    levels.push(worstOf(miles))
  }
  return levels.every((level) => level === levels[0]) ? [] : levels
}

/** When the recommended route is Low the whole way: how long the driver can wait before that changes. */
export function goodDeparture(plan: Plan): GoodDeparture | null {
  const { heatmap, routes } = plan
  const [route] = routes
  if (!heatmap || route.worst_risk !== 'low') return null
  const starts = laterStarts(plan, heatmap)
  const worst = (later: number) => {
    const miles = starts.miles(route, later)
    return miles && worstOf(miles)
  }
  let last = 0
  let next = worst(1)
  while (next === 0) {
    last++
    next = worst(last + 1)
  }
  if (!last && next === null) return null // nothing is known about later
  return { route, until: last ? starts.clock(last) : null, next }
}
