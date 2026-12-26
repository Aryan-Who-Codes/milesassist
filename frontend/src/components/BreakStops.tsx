import { useQuery } from '@tanstack/react-query'
import { findTruckStops } from '../api/client'
import type { Route } from '../api/types'
import { searchPoint, stopsBefore } from '../lib/truckStops'

const mapsLink = (lat: number, lon: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`

/** Where to take the break: truck stops beside the road, shortly before it is due. They come after the plan and never hold it up. */
export function BreakStops({ route, mile }: { route: Route; mile: number }) {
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
    <ul aria-label="Truck stops before the break" className="mt-2 divide-y divide-slate-200 rounded-xl bg-white">
      {stops.map(({ name, town, lat, lon, mile }) => (
        <li key={`${lat},${lon}`}>
          <a
            href={mapsLink(lat, lon)}
            target="_blank"
            rel="noreferrer"
            title={`Open ${name} in Google Maps`}
            className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 py-2 text-[13px] leading-tight no-underline"
          >
            <span className="min-w-0">
              <span className="block font-semibold wrap-anywhere text-ink underline underline-offset-2">{name}</span>
              <span className="mt-0.5 block text-slate-600">{town}</span>
            </span>
            <span className="shrink-0 text-slate-600 tabular-nums">mile {Math.round(mile).toLocaleString('en-US')}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}

const NOTE = 'mt-1.5 text-[13px] leading-snug text-slate-600'
