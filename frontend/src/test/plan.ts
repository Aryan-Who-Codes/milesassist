import type { Checkpoint, Plan, Route } from '../api/types'

const MILES = { low: 100, moderate: 0, high: 0, severe: 0, no_travel: 0 }

export function makeCheckpoint(changes: Partial<Checkpoint> = {}): Checkpoint {
  return {
    mile: 0,
    lat: 40,
    lon: -90,
    eta_utc: '2027-01-10T14:00:00Z',
    wind_mph: 8,
    gust_mph: 14,
    rain_in_hr: 0,
    snow_in_hr: 0,
    risk: 'low',
    reason: 'Wind, rain and snow are all below Moderate',
    from_mile: 0,
    to_mile: 50,
    ...changes,
  }
}

/** 100 miles due north in two hours. */
export function makeRoute(id: string, changes: Partial<Route> = {}): Route {
  return {
    id,
    label: `Route ${id}`,
    extra: false,
    abroad: [],
    distance_miles: 100,
    duration_seconds: 7200,
    duration_label: '2 h 0 min',
    arrival_utc: '2027-01-10T16:00:00Z',
    miles_by_risk: MILES,
    average_risk: 0,
    worst_risk: 'low',
    line: [
      [-90, 40],
      [-90, 41],
    ],
    checkpoints: [makeCheckpoint(), makeCheckpoint({ mile: 100, lat: 41, eta_utc: '2027-01-10T16:00:00Z', from_mile: 50, to_mile: 100 })],
    recommended: false,
    fastest: false,
    ...changes,
  }
}

/** Route B is recommended. Route A is faster, but has 50 miles of Severe rain. */
export function makePlan(changes: Partial<Plan> = {}): Plan {
  return {
    generated_at: '2027-01-10T12:30:00Z',
    departure_utc: '2027-01-10T14:00:00Z',
    origin: { label: 'Rushville, IL', lat: 40, lon: -90, timezone: 'America/Chicago' },
    destination: { label: 'Port Byron, IL', lat: 41, lon: -90, timezone: 'America/Chicago' },
    routes: [
      makeRoute('B', { recommended: true }),
      makeRoute('A', {
        fastest: true,
        duration_seconds: 5400,
        duration_label: '1 h 30 min',
        miles_by_risk: { ...MILES, low: 50, severe: 50 },
        average_risk: 1.5,
        worst_risk: 'severe',
        checkpoints: [makeCheckpoint(), makeCheckpoint({ mile: 100, risk: 'severe', rain_in_hr: 0.6, reason: 'Rain 0.6 in/hr is Severe' })],
      }),
    ],
    routes_note: null,
    recommendation: {
      reason: 'Route B has fewer Severe miles (0) than Route A (50 more).',
      trade_off: 'It takes 30 min longer than the fastest route (Route A).',
      do_not_travel: false,
    },
    heatmap: {
      cell_degrees: 0.1,
      hours: 48,
      cells: [
        { lat: 40, lon: -90, risk: '03'.padEnd(49, '0'), cause: '-r'.padEnd(49, '-') },
        { lat: 41, lon: -90, risk: '0'.repeat(49), cause: '-'.repeat(49) },
      ],
    },
    ...changes,
  }
}
