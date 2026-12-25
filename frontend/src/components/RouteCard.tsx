import type { CSSProperties } from 'react'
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
  const [arrivalDay, arrivalTime] = formatTime(route.arrival_utc, plan.destination.timezone).split(', ')
  const sameZone = plan.origin.timezone === plan.destination.timezone
  const { do_not_travel } = plan.recommendation
  const color = routeColor(plan, route.id)
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`route-card relative block w-full rounded-2xl p-3.5 text-left ${route.recommended ? 'pt-5' : ''} ${selected ? 'route-card-selected' : ''}`}
      style={{ '--route': color } as CSSProperties}
    >
      {route.recommended && (
        <span
          className={`skeleton-skip absolute -top-3 left-3.5 flex items-center gap-1 rounded-full py-1 pr-2.5 pl-2 text-xs leading-none font-bold text-on-sign ring-2 ring-white ${do_not_travel ? 'bg-sign-stop' : 'bg-sign-go'}`}
        >
          <Icon name={do_not_travel ? 'warning' : 'check'} className="h-3.5 w-3.5 stroke-3" />
          <span className="pt-0.5">{do_not_travel ? 'Least bad' : 'Recommended'}</span>
        </span>
      )}
      <div className="flex items-center gap-3">
        <RouteBadge id={route.id} color={color} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm leading-tight text-slate-600">
            <span>
              <strong className="text-ink">{route.label}</strong>, {formatMiles(route.distance_miles)}
            </span>
            {route.extra && (
              <span
                title="TomTom suggested fewer than three routes, so we searched for another way there."
                className="skeleton-skip rounded-full bg-amber-100 px-2 pt-1 pb-0.5 text-xs leading-none font-bold whitespace-nowrap text-amber-900"
              >
                Extra option
              </span>
            )}
          </p>
          <p className="mt-0.5 text-[1.6rem] leading-none font-extrabold max-[22rem]:text-xl max-[22rem]:leading-[1.6rem] tracking-tight whitespace-nowrap tabular-nums">
            {route.duration_label}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm leading-tight text-slate-600">Arrives {arrivalDay}</p>
          <p className="mt-0.5 text-lg leading-[1.6rem] font-bold max-[26rem]:text-base max-[26rem]:leading-[1.6rem] whitespace-nowrap tabular-nums">
            {arrivalTime}
          </p>
        </div>
      </div>

      <div className="mt-3">
        <RouteRoad route={route} selected={selected} />
      </div>

      <ul aria-label="Miles by weather risk" className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm leading-tight">
        {RISK_LEVELS.filter(({ key }) => route.miles_by_risk[key] > 0).map((risk) => (
          <li key={risk.key} className="flex items-center gap-1.5">
            <RiskSwatch risk={risk} />
            <span className="pt-0.5">
              {risk.label} <strong className="tabular-nums">{formatMiles(Math.max(1, route.miles_by_risk[risk.key]))}</strong>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm leading-tight text-slate-600 tabular-nums">
        <span>
          Avg risk <strong className="text-ink">{route.average_risk.toFixed(2)}</strong> of 4
        </span>
        <span>{extraMinutes > 0 ? `${formatDuration(extraMinutes * 60)} slower` : <strong className="text-go">Fastest</strong>}</span>
      </p>
      {!sameZone && (
        <p className="mt-1.5 text-sm leading-tight text-slate-600">
          Arrives {formatTime(route.arrival_utc, plan.origin.timezone)} on the origin's clock
        </p>
      )}
    </button>
  )
}
