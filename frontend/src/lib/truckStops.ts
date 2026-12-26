import type { Route, TruckStop } from '../api/types'
import { pointsAlong } from './geo'

const LOOK_BACK_MILES = 45 // about 40 minutes of driving before the break is due
const OFF_ROUTE_MILES = 2 // an exit and a few blocks, but not the next highway
const MILES_PER_DEGREE = 69.1
const SHOWN = 3

export interface StopOnRoute extends TruckStop {
  mile: number
}

const firstMile = (breakMile: number) => Math.max(0, breakMile - LOOK_BACK_MILES)

/** The middle of the stretch before the break. The server looks around it. */
export function searchPoint(route: Route, breakMile: number): { lat: number; lon: number } {
  const [[lon, lat]] = pointsAlong(route.line, [(firstMile(breakMile) + breakMile) / 2 / route.distance_miles])
  return { lat, lon }
}

/** The last few truck stops beside this road that the driver reaches before the break is due, in driving order. */
export function stopsBefore(route: Route, breakMile: number, stops: TruckStop[]): StopOnRoute[] {
  const from = firstMile(breakMile)
  const miles = Array.from({ length: Math.floor((breakMile - from) * 4) + 1 }, (_, i) => from + i / 4)
  const road = pointsAlong(
    route.line,
    miles.map((mile) => mile / route.distance_miles),
  )
  const found: StopOnRoute[] = []
  for (const stop of stops) {
    const squeeze = Math.cos((stop.lat * Math.PI) / 180)
    const gaps = road.map(([lon, lat]) => Math.hypot((lon - stop.lon) * squeeze, lat - stop.lat) * MILES_PER_DEGREE)
    const nearest = Math.min(...gaps)
    if (nearest <= OFF_ROUTE_MILES) found.push({ ...stop, mile: miles[gaps.indexOf(nearest)] })
  }
  return found.sort((a, b) => a.mile - b.mile).slice(-SHOWN)
}
