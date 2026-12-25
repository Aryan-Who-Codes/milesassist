import type { ReactNode } from 'react'
import type { Plan, Route } from '../api/types'
import { formatDuration, formatMiles, formatTime, wholeMinutes } from '../lib/format'
import { RISK_LEVELS, routeColor } from '../lib/risk'
import { Icon } from './Icon'
import { RiskSwatch } from './RiskLabels'
import { RouteBadge } from './RouteBadge'
import { RouteRoad } from './RouteRoad'

interface Props {
  plan: Plan
  route: Route
  selected: boolean
  onSelect: () => void
}

export function RouteCard({ plan, route, selected, onSelect }: Props) {
  const fastest = Math.min(...plan.routes.map((r) => r.duration_seconds))
  const extraMinutes = wholeMinutes(route.duration_seconds) - wholeMinutes(fastest) // matches the drive times on the cards
  const [arrival, onOriginClock] = [plan.destination, plan.origin].map(({ timezone }) => formatTime(route.arrival_utc, timezone))
  const [weekday, time] = arrival.split(', ') // "Fri, 9:53 PM EST"
  const [clock, half, zone] = time.split(' ')
  const day = `${half} ${zone}, ${weekday}`
  const { do_not_travel } = plan.recommendation
  const color = routeColor(plan, route.id)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`route-card block w-full rounded-[20px] p-4 text-left tabular-nums ${selected ? 'route-card-selected' : ''}`}
    >
      <span className="flex items-center gap-3">
        <RouteBadge id={route.id} color={color} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-base leading-tight font-semibold tracking-[-0.02em]">{route.label}</span>
            {route.recommended && (
              <Tag className={do_not_travel ? 'bg-sign-stop text-on-stop' : 'bg-sign-go text-on-sign'}>
                {do_not_travel ? 'Least bad' : 'Recommended'}
              </Tag>
            )}
            {!extraMinutes && <Tag className="inset-ring inset-ring-slate-400">Fastest</Tag>}
            {route.extra && (
              <Tag
                className="bg-amber-100 text-amber-900"
                title="TomTom suggested fewer than three routes, so we searched for another way there."
              >
                Extra option
              </Tag>
            )}
          </span>
          <span className="mt-1 block text-[13px] leading-tight text-slate-600">
            {formatMiles(route.distance_miles)}
            {extraMinutes > 0 && `, ${formatDuration(extraMinutes * 60)} slower`}
          </span>
        </span>
      </span>

      <span className="mt-4 flex justify-between gap-3">
        <Fact name="Drive">
          <span className="text-[1.35rem] leading-tight font-bold tracking-[-0.035em]">{route.duration_label}</span>
        </Fact>
        <Fact name="Arrives" right>
          <span className="text-[1.35rem] leading-tight font-bold tracking-[-0.035em]">{clock}</span>{' '}
          <span className="text-[13px] font-semibold">{day}</span>
        </Fact>
      </span>
      {/* Buffalo and Detroit have two time zones with the same clock */}
      {onOriginClock !== arrival && (
        <span className="mt-0.5 block text-right text-xs leading-tight text-slate-600">{onOriginClock} on the origin's clock</span>
      )}

      <span className="mt-3 block">
        <RouteRoad route={route} />
      </span>
      <span className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] leading-tight">
        {RISK_LEVELS.filter(({ key }) => route.miles_by_risk[key] > 0).map((risk) => (
          <span key={risk.key} className="flex items-center gap-1.5">
            <RiskSwatch risk={risk} />
            <span>
              {risk.label} <strong className="font-semibold">{formatMiles(Math.max(1, route.miles_by_risk[risk.key]))}</strong>
            </span>
          </span>
        ))}
      </span>

      <span className="mt-3 flex items-center justify-between gap-3 border-t border-ink/10 pt-3 text-[13px] leading-tight text-slate-600">
        <span>
          Avg risk <strong className="font-semibold text-ink">{route.average_risk.toFixed(2)}</strong> of 4
        </span>
        <span className={`flex items-center gap-1.5 font-semibold text-ink ${selected ? '' : 'show-on-map'}`}>
          <Icon name={selected ? 'check' : 'map'} className="h-4 w-4" />
          {selected ? 'On the map' : 'Show on map'}
        </span>
      </span>
    </button>
  )
}

function Fact({ name, right, children }: { name: string; right?: boolean; children: ReactNode }) {
  return (
    <span className={`whitespace-nowrap ${right ? 'text-right' : ''}`}>
      <span className="block text-xs leading-tight text-slate-600">{name} </span>
      <span className="mt-0.5 block">{children}</span>
    </span>
  )
}

function Tag({ className, title, children }: { className: string; title?: string; children: string }) {
  return (
    <span title={title} className={`rounded-full px-2 py-1 text-[11px] leading-none font-semibold whitespace-nowrap ${className}`}>
      {children}
    </span>
  )
}
