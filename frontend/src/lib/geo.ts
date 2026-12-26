import type { RiskKey, Route } from '../api/types'

type Point = [lon: number, lat: number]

/** How far along the line each of its points is. Flat distances are fine here: only their proportions matter. */
function lengthsOf(line: Point[]): number[] {
  const squeeze = Math.cos((line[0][1] * Math.PI) / 180)
  const soFar = [0]
  for (let i = 1; i < line.length; i++) {
    soFar.push(soFar[i - 1] + Math.hypot((line[i][0] - line[i - 1][0]) * squeeze, line[i][1] - line[i - 1][1]))
  }
  return soFar
}

/** The point at this share (0 to 1) of the line's length, and the index of the next corner after it. */
function locate(line: Point[], soFar: number[], share: number): { point: Point; next: number } {
  const wanted = share * soFar[soFar.length - 1]
  const next = soFar.findIndex((length, i) => i > 0 && length >= wanted)
  if (next === -1) return { point: line[line.length - 1], next: line.length }
  const [from, to] = [line[next - 1], line[next]]
  const part = (wanted - soFar[next - 1]) / (soFar[next] - soFar[next - 1] || 1)
  return { point: [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part], next }
}

export function pointsAlong(line: Point[], shares: number[]): Point[] {
  const soFar = lengthsOf(line)
  return shares.map((share) => locate(line, soFar, share).point)
}

/** Clockwise from north, as it looks on the map. */
function bearing([lon1, lat1]: Point, [lon2, lat2]: Point): number {
  const squeeze = Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180)
  return (Math.atan2((lon2 - lon1) * squeeze, lat2 - lat1) * 180) / Math.PI
}

/** How far the truck is at that moment (ms), when it drives without stops. */
export function mileAt({ checkpoints, distance_miles }: Route, now: number): number {
  const next = checkpoints.findIndex((c) => Date.parse(c.eta_utc) > now)
  if (next === -1) return distance_miles // it has arrived and stays there
  if (next === 0) return 0
  const [from, to] = [checkpoints[next - 1], checkpoints[next]]
  const [left, arrives] = [Date.parse(from.eta_utc), Date.parse(to.eta_utc)]
  return from.mile + ((to.mile - from.mile) * (now - left)) / (arrives - left)
}

/** The other way round: when (ISO time) the truck is at that mile. */
export function timeAt({ checkpoints }: Route, mile: number): string {
  const next = Math.max(
    1,
    checkpoints.findIndex((c) => c.mile >= mile),
  )
  const [from, to] = [checkpoints[next - 1], checkpoints[next]]
  const [left, arrives] = [Date.parse(from.eta_utc), Date.parse(to.eta_utc)]
  return new Date(left + ((arrives - left) * (mile - from.mile)) / (to.mile - from.mile)).toISOString()
}

export interface TruckPose {
  position: Point
  heading: number // degrees, clockwise from north
  driven: Point[] // the road behind the truck
  risk: RiskKey // of the checkpoint that stands for this stretch
}

const riskAtMile = ({ checkpoints }: Route, mile: number): RiskKey =>
  (checkpoints.find((c) => mile <= c.to_mile) ?? checkpoints[checkpoints.length - 1]).risk

/** The weather risk the truck itself meets, `hour` hours after the departure. */
export const truckRisk = (route: Route, departureUtc: string, hour: number): RiskKey =>
  riskAtMile(route, mileAt(route, Date.parse(departureUtc) + hour * 3_600_000))

/** Where the truck is at that hour after the departure, and which way it points. */
export function truckPose(route: Route, departureUtc: string, hour: number): TruckPose {
  const { line, distance_miles: total } = route
  const mile = mileAt(route, Date.parse(departureUtc) + hour * 3_600_000)
  const share = mile / total
  // Looks a little behind and ahead, so the truck follows the road without shaking at every small bend.
  const reach = Math.max(4 / total, 0.008)
  const soFar = lengthsOf(line)
  const here = locate(line, soFar, share)
  const [behind, ahead] = [share - reach, share + reach].map((s) => locate(line, soFar, Math.min(Math.max(s, 0), 1)).point)
  return {
    position: here.point,
    heading: bearing(behind, ahead),
    driven: [...line.slice(0, here.next), here.point],
    risk: riskAtMile(route, mile),
  }
}

const TAG_SHARES = Array.from({ length: 33 }, (_, i) => 0.1 + i * 0.025) // 10% to 90% of the way

/** The place for a route's name tag: where it runs farthest from the other routes. */
export function tagPosition(route: Route, routes: Route[]): Point {
  const others = routes.filter((r) => r !== route).flatMap((r) => pointsAlong(r.line, TAG_SHARES))
  if (!others.length) return pointsAlong(route.line, [0.5])[0]
  const gap = ([lon, lat]: Point) => Math.min(...others.map((other) => Math.hypot(other[0] - lon, other[1] - lat)))
  return pointsAlong(route.line, TAG_SHARES).reduce((best, point) => (gap(point) > gap(best) ? point : best))
}
