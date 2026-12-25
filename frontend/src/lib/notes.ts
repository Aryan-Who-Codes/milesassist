import type { Plan, PlanRequest, Route } from '../api/types'
import { requiredBreaks } from './breaks'
import { formatMiles, formatPounds, formatTime } from './format'
import { RISK_LEVELS } from './risk'

const FAR_AHEAD_H = 72
const STRONG_GUST_MPH = 45
const MAX_GROSS_LB = 80_000 // US federal limit on Interstates for truck, trailer and cargo together

/** A warning when the truck is over the normal US limit. Without an empty weight, only the cargo counts. */
export function overweightNote(loadLb: number, emptyLb: number | null): string | null {
  const total = loadLb + (emptyLb ?? 0)
  if (!(total > MAX_GROSS_LB)) return null // also when a weight is not a number yet
  const what = emptyLb ? `Truck and cargo together weigh ${formatPounds(total)}` : `The cargo alone weighs ${formatPounds(total)}`
  return `${what}. That is over the normal US limit of ${formatPounds(MAX_GROSS_LB)}, so this trip may need a permit.`
}

/** A title that says enough on its own, and the detail for who wants to know more. */
export interface PlanNote {
  urgent: boolean // it can hurt somebody, break a rule or stop the trip. Anything else is only good to know.
  title: string
  text: string
}

/** "Route A and Route C go through Canada". The weather can't tell a driver that. */
function borderNotes(routes: Route[], chosen: Route): PlanNote[] {
  const countries = [...new Set(routes.flatMap((route) => route.abroad))]
  return countries.map((country) => {
    const names = routes
      .filter((route) => route.abroad.includes(country))
      .map((route) => route.label)
      .sort()
    const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} go` : `${names[0]} goes`
    return {
      urgent: chosen.abroad.includes(country), // no papers are needed for a road that is not taken
      title: `${who} through ${country}`,
      text: 'The truck, the driver and the load need papers for the border. The drive time leaves out the stop there.',
    }
  })
}

/** Things to know about this plan before relying on it. */
export function planNotes(plan: Plan, trip?: PlanRequest, chosen = plan.routes[0]): PlanNote[] {
  const notes: PlanNote[] = []
  const best = plan.routes[0]
  const overweight = trip && overweightNote(trip.load_lb, trip.empty_weight_lb)
  if (overweight) notes.push({ urgent: true, title: 'The truck is over the normal weight limit', text: overweight })

  const gustiest = best.checkpoints.reduce((a, b) => (b.gust_mph > a.gust_mph ? b : a))
  if (gustiest.gust_mph >= STRONG_GUST_MPH) {
    notes.push({
      urgent: true,
      title: `Gusts to ${Math.round(gustiest.gust_mph)} mph near mile ${Math.round(gustiest.mile)}`,
      text: `On ${best.label}. The ratings use steady wind, so take extra care with a high or empty trailer.`,
    })
  }

  const breaks = requiredBreaks(best)
  if (breaks?.rests) {
    const firstRest = Math.floor(breaks.stops.find(({ kind }) => kind === 'rest')!.mile)
    const rests = breaks.rests === 1 ? 'the 10-hour rest' : `the ${breaks.rests} rests of 10 hours`
    notes.push({
      urgent: true,
      title: `One driver has to rest 10 hours by mile ${firstRest.toLocaleString('en-US')}`,
      text:
        `This is more than 11 hours of driving. With ${rests} and the 30 min breaks that US rules ask for, one driver arrives ` +
        `${formatTime(breaks.arrival, plan.destination.timezone)}. The ratings leave out these stops, so the weather after them can be different.`,
    })
  }

  notes.push(...borderNotes(plan.routes, chosen))

  const hoursAhead = (Date.parse(best.arrival_utc) - Date.parse(plan.generated_at)) / 3_600_000
  if (hoursAhead > FAR_AHEAD_H) {
    notes.push({
      urgent: false,
      title: 'Check the forecast again the day before',
      text: 'Forecasts more than three days ahead change a lot. Plan this trip again the day before you leave.',
    })
  }
  if (plan.routes_note) notes.push({ urgent: false, title: 'Fewer than three routes', text: plan.routes_note })
  if (!plan.heatmap) {
    notes.push({ urgent: false, title: 'No forecast map right now', text: 'The routes and their ratings are complete.' })
  }
  return notes
}

/** Miles at each risk level above Low, worst first. A short bad stretch still counts as a mile. */
export function riskyMiles(route: Route): string[] {
  return RISK_LEVELS.slice(1)
    .reverse()
    .filter(({ key }) => route.miles_by_risk[key] > 0)
    .map(({ key, label }) => `${label} for ${formatMiles(Math.max(1, route.miles_by_risk[key]))}`)
}

/** "Weather risk: Severe for 42 mi, High for 10 mi. The rest is Low." */
export function riskVerdict(route: Route): string {
  const parts = riskyMiles(route)
  if (!parts.length) return 'Low weather risk the whole way.'
  return `Weather risk: ${parts.join(', ')}.${route.miles_by_risk.low > 0 ? ' The rest is Low.' : ''}`
}
