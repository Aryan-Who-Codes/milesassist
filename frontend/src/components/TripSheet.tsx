import type { Plan, PlanRequest, Route } from '../api/types'
import { requiredBreaks } from '../lib/breaks'
import { formatClock, formatMiles, formatPounds, formatTime, formatTyped, zoneName } from '../lib/format'
import { riskVerdict } from '../lib/notes'
import { RISK_BY_KEY } from '../lib/risk'
import { alertText, useRoadAlerts } from './RoadAlerts'

const CELL = 'border-b border-[#bbb] py-1 pr-3 text-left'

/** The chosen route on paper, for the cab. Only the printer sees it. Paper is white, so the colours are fixed. */
export function TripSheet({ plan, route, trip }: { plan: Plan; route: Route; trip: PlanRequest }) {
  const { origin, destination, recommendation } = plan
  const alerts = useRoadAlerts(plan, route)
  const breaks = requiredBreaks(route)
  return (
    <article className="trip-sheet" aria-hidden="true">
      <h1 className="text-2xl font-extrabold">
        {origin.label} to {destination.label}
      </h1>
      <p className="mt-1">
        {route.label}, {formatMiles(route.distance_miles)}, {route.duration_label} of driving. Load {formatPounds(trip.load_lb)}.
      </p>
      <p>
        Leave {formatTyped(trip.departure)}. Arrive {formatTime(route.arrival_utc, destination.timezone)} without stops
        {breaks && `, ${formatTime(breaks.arrival, destination.timezone)} with the breaks below`}.
      </p>
      <p className="mt-2 font-bold">
        {recommendation.do_not_travel && 'DO NOT TRAVEL AT THIS TIME. '}
        {riskVerdict(route)}
      </p>
      {alerts.map((alert) => (
        <p key={alert.event}>National Weather Service: {alertText(alert, origin.timezone)}</p>
      ))}
      {breaks && (
        <ul className="mt-2">
          {breaks.stops.map(({ kind, mile }) => (
            <li key={mile}>
              By mile {Math.floor(mile).toLocaleString('en-US')}: {kind === 'break' ? '30 min break' : '10 hours of rest'}
            </li>
          ))}
        </ul>
      )}
      <table className="mt-4 w-full border-collapse tabular-nums">
        <thead>
          <tr>
            {['Mile', `Time (${zoneName(origin.timezone, 'shortGeneric')})`, 'Risk', 'Wind mph', 'Gusts', 'Rain in/hr', 'Snow in/hr'].map(
              (name) => (
                <th key={name} className={CELL}>
                  {name}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {route.checkpoints.map((c, i) => (
            <tr key={i} className={c.risk === 'low' ? '' : 'font-bold'}>
              <td className={CELL}>{Math.round(c.mile)}</td>
              <td className={CELL}>{formatClock(c.eta_utc, origin.timezone)}</td>
              <td className={CELL}>{RISK_BY_KEY[c.risk].label}</td>
              <td className={CELL}>{c.wind_mph}</td>
              <td className={CELL}>{c.gust_mph}</td>
              <td className={CELL}>{c.rain_in_hr}</td>
              <td className={CELL}>{c.snow_in_hr}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs">
        The times are for driving without stops. Forecast of {formatTime(plan.generated_at, origin.timezone)}, it can change, so check
        conditions before you drive. MilesAssist. Weather: Open-Meteo. Routes: TomTom.
      </p>
    </article>
  )
}
