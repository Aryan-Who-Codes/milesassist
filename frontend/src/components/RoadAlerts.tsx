import { useQuery } from '@tanstack/react-query'
import { fetchRoadAlerts } from '../api/alerts'
import type { Plan, Route } from '../api/types'
import { formatTime } from '../lib/format'
import { Note } from './Notices'

/** What the US National Weather Service warns about on this road. It comes after the plan and never holds it up. */
export function RoadAlerts({ plan, route }: { plan: Plan; route: Route }) {
  const { data: alerts } = useQuery({
    queryKey: ['alerts', plan.generated_at, plan.departure_utc, route.id, route.distance_miles],
    queryFn: ({ signal }) => fetchRoadAlerts(route, signal),
    staleTime: 10 * 60_000,
    retry: false,
  })
  if (!alerts?.length) return null
  return (
    <Note>
      <strong>National Weather Service on {route.label}:</strong>{' '}
      {alerts.map(({ event, fromMile, toMile, ends }) => {
        const [from, to] = [Math.round(fromMile), Math.round(toMile)]
        return (
          <span key={event} className="block">
            {event}, {to === 0 ? 'at the start' : from === to ? `near mile ${from}` : `miles ${from} to ${to}`}, until{' '}
            {formatTime(ends, plan.origin.timezone)}.
          </span>
        )
      })}
      <a href="https://www.weather.gov/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
        Read it on weather.gov
      </a>
    </Note>
  )
}
