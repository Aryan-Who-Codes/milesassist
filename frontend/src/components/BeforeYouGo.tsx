import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchRoadAlerts, type RoadAlert } from '../api/alerts'
import type { Plan, PlanRequest, Route } from '../api/types'
import { formatTime } from '../lib/format'
import { planNotes } from '../lib/notes'
import { Icon } from './Icon'
import { TONES } from './Message'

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

function whereOn({ fromMile, toMile }: RoadAlert): string {
  const [from, to] = [Math.round(fromMile), Math.round(toMile)]
  return to === 0 ? 'at the start' : from === to ? `near mile ${from}` : `miles ${from} to ${to}`
}

export const alertText = (alert: RoadAlert, timezone: string) =>
  `${alert.event}, ${whereOn(alert)}, until ${formatTime(alert.ends, timezone)}.`

/**
 * What a driver has to act on is yellow: official warnings of the US National Weather Service on the chosen road, which come after the
 * plan and never hold it up, and our own urgent notes. The rest is grey, so that yellow keeps its meaning.
 */
export function BeforeYouGo({ plan, route, trip }: { plan: Plan; route: Route; trip?: PlanRequest }) {
  const alerts = useRoadAlerts(plan, route)
  const notes = planNotes(plan, trip, route)
  const urgent = notes.filter((note) => note.urgent)
  const others = notes.filter((note) => !note.urgent)
  const count = alerts.length + urgent.length
  return (
    <>
      {count > 0 && (
        <section aria-label="Before you go" className={`rounded-2xl text-ink ${TONES.warning.box}`}>
          <h2 className={HEADING}>
            <Icon name={TONES.warning.icon} className={`h-[18px] w-[18px] ${TONES.warning.iconColor}`} />{' '}
            {count === 1 ? 'Check this warning' : `Check these ${count} warnings`} before you go
          </h2>
          {alerts.map((alert) => (
            <Row key={alert.event} title={`${alert.event}, ${whereOn(alert)}`} open={count === 1}>
              From the National Weather Service, until {formatTime(alert.ends, plan.origin.timezone)}.{' '}
              <a href="https://www.weather.gov/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Read it on weather.gov
              </a>
            </Row>
          ))}
          {urgent.map(({ title, text }) => (
            <Row key={title} title={title} open={count === 1}>
              {text}
            </Row>
          ))}
        </section>
      )}
      {others.length > 0 && (
        <section aria-label="Good to know" className={`rounded-2xl text-ink ${TONES.info.box}`}>
          <h2 className={HEADING}>
            <Icon name={TONES.info.icon} className={`h-[18px] w-[18px] ${TONES.info.iconColor}`} /> Good to know
          </h2>
          {others.map(({ title, text }) => (
            <Row key={title} title={title}>
              {text}
            </Row>
          ))}
        </section>
      )}
    </>
  )
}

const HEADING = 'flex items-center gap-2 px-4 pt-3 pb-1.5 text-sm font-semibold tracking-[-0.015em]'

function Row({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="border-t border-ink/10 first-of-type:border-t-0">
      <summary className="px-4 py-2.5 text-[13px] leading-snug font-medium pointer-coarse:py-3">{title}</summary>
      <p className="-mt-1 pr-9 pb-3 pl-4 text-[13px] leading-snug text-slate-700">{children}</p>
    </details>
  )
}
