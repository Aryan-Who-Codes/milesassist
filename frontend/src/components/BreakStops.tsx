import { useQuery } from '@tanstack/react-query'
import { findTruckStops } from '../api/client'
import type { Route } from '../api/types'
import { formatClock } from '../lib/format'
import { timeAt } from '../lib/geo'
import { searchPoint, type StopOnRoute, stopsBefore } from '../lib/truckStops'
import { Icon } from './Icon'

interface Props {
  route: Route
  mile: number // where the break is due
  timezone: string // of the origin, like the checkpoints
  onShow: (stop: StopOnRoute) => void
}

/** Where to take the break: truck stops beside the road, shortly before it is due. They come after the plan and never hold it up. */
export function BreakStops({ route, mile, timezone, onShow }: Props) {
  const point = searchPoint(route, mile)
  const { data, isError } = useQuery({
    queryKey: ['truck-stops', point],
    queryFn: ({ signal }) => findTruckStops(point, signal),
    staleTime: 60 * 60_000,
    retry: 2, // a search that fails once usually works a second later
  })
  if (isError) return <p className={NOTE}>The truck stops could not be loaded.</p>
  if (!data) return <p className={NOTE}>Looking for truck stops…</p>
  const stops = stopsBefore(route, mile, data)
  if (!stops.length) return <p className={NOTE}>We found no truck stop beside the road in the 45 miles before that, so plan it early.</p>
  return (
    // folded, because the answer matters more: the line on top already says when the last chance is
    <details className="mt-2.5 overflow-hidden rounded-xl bg-white text-[13px] leading-tight">
      <summary className="min-h-11 px-3 py-2 -outline-offset-2 hover:bg-slate-200">
        <span className="font-semibold text-ink">
          {stops.length === 1 ? '1 truck stop' : `${stops.length} truck stops`} just before it
          <span className="mt-0.5 block font-normal text-slate-600">
            {stops.length === 1 ? 'You reach it' : 'You reach the last one'} at {clock(route, stops[stops.length - 1].mile, timezone)}
          </span>
        </span>
      </summary>
      <ol className="border-t border-slate-200">
        {stops.map((stop, i) => (
          <li key={`${stop.lat},${stop.lon}`}>
            <button
              type="button"
              title={`Show ${stop.name} on the map`}
              onClick={() => onShow(stop)}
              className={`${ROW} text-left -outline-offset-2 hover:bg-slate-200 focus-visible:rounded-xl`}
            >
              <Road first={i === 0} />
              <span className={`${SIGN} bg-ink text-white`}>
                <Icon name="pin" className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold wrap-anywhere text-ink">{stop.name}</span>
                <span className="mt-0.5 block text-slate-600">{stop.town}</span>
              </span>
              <When route={route} mile={stop.mile} timezone={timezone} />
            </button>
          </li>
        ))}
        <li className={ROW}>
          <Road last />
          <span className={`${SIGN} bg-white text-ink inset-ring-2 inset-ring-ink`}>
            <Icon name="pause" className="h-3 w-3" />
          </span>
          <span className="flex-1 font-semibold text-ink">Break due</span>
          <When route={route} mile={mile} timezone={timezone} />
        </li>
      </ol>
    </details>
  )
}

/** "5:38 PM", without the day: it is the day of the trip or the night after it. */
const clock = (route: Route, mile: number, timezone: string) => formatClock(timeAt(route, mile), timezone).replace(/^\w+,? /, '')

/** The piece of road through one row, so that the rows together are one road. */
function Road({ first, last }: { first?: boolean; last?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute left-[23px] w-0.5 bg-ink ${first ? 'top-1/2' : 'top-0'} ${last ? 'bottom-1/2' : 'bottom-0'}`}
    />
  )
}

function When({ route, mile, timezone }: { route: Route; mile: number; timezone: string }) {
  return (
    <span className="shrink-0 text-right tabular-nums">
      <span className="block font-semibold text-ink">{clock(route, mile, timezone)}</span>
      <span className="mt-0.5 block text-slate-600">mile {Math.floor(mile).toLocaleString('en-US')}</span>
    </span>
  )
}

const ROW = 'relative flex min-h-13 w-full items-center gap-3 px-3 py-2'
const SIGN = 'relative grid h-6 w-6 shrink-0 place-items-center rounded-full'
const NOTE = 'mt-1.5 text-[13px] leading-snug text-slate-600'
