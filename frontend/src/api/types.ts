/** The JSON of the Django API. backend/trips/tests/test_contract.py checks these names against a real answer. */

export type RiskKey = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'
export type Interval = 10 | 25 | 50

export interface Place {
  title: string
  lat: number
  lon: number
  timezone: string // "America/Chicago"
}

export interface TruckStop {
  name: string
  town: string // "Cheyenne, WY"
  lat: number
  lon: number
}

export interface PlanRequest {
  origin: { label: string; lat: number; lon: number }
  destination: { label: string; lat: number; lon: number }
  departure: string // clock time at the origin, "2026-12-26T08:00"
  load_lb: number
  empty_weight_lb: number | null
  interval_miles: Interval
}

export interface Plan {
  generated_at: string
  departure_utc: string
  origin: Stop
  destination: Stop
  routes: Route[] // best first
  routes_note: string | null // set when there are fewer than 3 routes
  recommendation: Recommendation
  heatmap: Heatmap | null // null when only the heatmap weather could not be fetched
}

export interface Stop {
  label: string
  lat: number
  lon: number
  timezone: string
}

export interface Route {
  id: string // "A"
  label: string // "Route A"
  extra: boolean // TomTom didn't suggest it, we searched for it
  abroad: string[] // "Canada" when the road leaves the US on the way
  distance_miles: number
  duration_seconds: number
  duration_label: string
  arrival_utc: string
  miles_by_risk: Record<RiskKey, number>
  average_risk: number
  worst_risk: RiskKey
  line: [number, number][] // [lon, lat]
  checkpoints: Checkpoint[]
  recommended: boolean
  fastest: boolean
}

export interface Checkpoint {
  mile: number
  lat: number
  lon: number
  eta_utc: string
  wind_mph: number
  gust_mph: number
  rain_in_hr: number
  snow_in_hr: number
  risk: RiskKey
  reason: string
  from_mile: number // the stretch of road this checkpoint stands for
  to_mile: number
}

export interface Recommendation {
  reason: string
  trade_off: string
  do_not_travel: boolean
}

export interface Heatmap {
  cell_degrees: number
  hours: number
  cells: HeatmapCell[]
}

/** One character per hour from the departure. */
export interface HeatmapCell {
  lat: number
  lon: number
  risk: string // '0' (Low) to '4' (No Travel), '-' without a forecast
  cause: string // 'w', 'r' or 's' for wind, rain or snow, '-' when the risk is Low
}
