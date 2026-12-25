import { useQuery } from '@tanstack/react-query'
import { fetchRoadAlerts, type RoadAlert } from '../api/alerts'
import type { Plan, Route } from '../api/types'
import { formatTime } from '../lib/format'
import { Note } from './Notices'

/** Asks once per route and plan, also when the page and the printed sheet both need the answer. */
export function useRoadAlerts(plan: Plan, route: Route): RoadAlert[] {
  const { data } = useQuery({
    queryKey: ['alerts', plan.generated_at, plan.departure_utc, route.id, route.distance_miles],
    queryFn: ({ signal }) => fetchRoadAlerts(route, signal),
    staleTime: 10 * 60_000,
    retry: false,
  })
  return data ?? []
}

export function alertText({ event, fromMile, toMile, ends }: RoadAlert, timezone: string): string {
  const [from, to] = [Math.round(fromMile), Math.round(toMile)]
  const where = to === 0 ? 'at the start' : from === to ? `near mile ${from}` : `miles ${from} to ${to}`
  return `${event}, ${where}, until ${formatTime(ends, timezone)}.`
}

/** What the US National Weather Service warns about on this road. It comes after the plan and never holds it up. */
export function RoadAlerts({ plan, route }: { plan: Plan; route: Route }) {
  const alerts = useRoadAlerts(plan, route)
  if (!alerts.length) return null
  return (
    <Note>
      <strong>National Weather Service on {route.label}:</strong>
      {alerts.map((alert) => (
        <span key={alert.event} className="block">
          {alertText(alert, plan.origin.timezone)}
        </span>
      ))}
      <a href="https://www.weather.gov/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
        Read it on weather.gov
      </a>
    </Note>
  )
}
