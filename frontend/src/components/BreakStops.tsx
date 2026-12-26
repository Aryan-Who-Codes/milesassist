import { useQuery } from '@tanstack/react-query'
import { findTruckStops } from '../api/client'
import type { Route } from '../api/types'
import { searchPoint, type StopOnRoute, stopsBefore } from '../lib/truckStops'
import { Icon } from './Icon'

interface Props {
  route: Route
  mile: number // where the break is due
  onShow: (stop: StopOnRoute) => void
}

/** Where to take the break: truck stops beside the road, shortly before it is due. They come after the plan and never hold it up. */
export function BreakStops({ route, mile, onShow }: Props) {
  const point = searchPoint(route, mile)
  const { data, isError } = useQuery({
    queryKey: ['truck-stops', point],
    queryFn: ({ signal }) => findTruckStops(point, signal),
    staleTime: 60 * 60_000,
    retry: false,
  })
  if (isError) return <p className={NOTE}>The truck stops could not be loaded.</p>
  if (!data) return <p className={NOTE}>Looking for truck stops…</p>
  const stops = stopsBefore(route, mile, data)
  if (!stops.length) return <p className={NOTE}>We found no truck stop beside the road in the 45 miles before that, so plan it early.</p>
  return (
    <ul aria-label="Truck stops before the break" className="mt-2 divide-y divide-slate-200 overflow-hidden rounded-xl bg-white">
      {stops.map((stop) => (
        <li key={`${stop.lat},${stop.lon}`}>
          <button
            type="button"
            title={`Show ${stop.name} on the map`}
            onClick={() => onShow(stop)}
            className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px] leading-tight -outline-offset-2 hover:bg-slate-200 focus-visible:rounded-xl"
          >
            <span className="min-w-0">
              <span className="block font-semibold wrap-anywhere text-ink">{stop.name}</span>
              <span className="mt-0.5 block text-slate-600">{stop.town}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5 text-slate-600 tabular-nums">
              mile {Math.round(stop.mile).toLocaleString('en-US')}
              <Icon name="pin" className="h-4 w-4" />
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

const NOTE = 'mt-1.5 text-[13px] leading-snug text-slate-600'
