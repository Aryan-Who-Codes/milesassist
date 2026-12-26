import type { ReactNode } from 'react'
import type { Plan, Route, Stop } from '../api/types'
import { requiredBreaks } from '../lib/breaks'
import type { GoodDeparture } from '../lib/betterDeparture'
import type { IconName } from '../lib/icons'
import { formatMiles, formatTime, formatTyped, townOf } from '../lib/format'
import { riskVerdict } from '../lib/notes'
import type { StopOnRoute } from '../lib/truckStops'
import { RISK_BY_KEY, RISK_LEVELS } from '../lib/risk'
import { BreakStops } from './BreakStops'
import { Icon } from './Icon'
import { RankingTable } from './RankingTable'
import { StartHours } from './StartHours'
import { TakeAlong } from './TakeAlong'

// Dark when the way is clear. Yellow warns and red stops, as on the road.
const ANSWER = { go: 'answer', caution: 'answer answer-caution', stop: 'answer answer-stop' }

/** One thing to know: what it is in a few words, and one line more. */
function Fact({ icon, title, children, below }: { icon: IconName; title: string; children: ReactNode; below?: ReactNode }) {
  return (
    <li className="flex gap-3 px-4 py-3">
      <Icon name={icon} className="mt-px h-[18px] w-[18px]" />
      <div className="min-w-0 flex-1">
        <h3 className="text-sm leading-tight font-semibold tracking-[-0.015em]">{title}</h3>
        <p className="mt-1 text-[13px] leading-snug text-slate-600">{children}</p>
        {below}
      </div>
    </li>
  )
}

interface Props {
  plan: Plan
  good: GoodDeparture | null
  onShowStop: (stop: StopOnRoute) => void
}

/** Answers "which way, and is it safe?" first. The reasoning comes after. */
export function RecommendationBanner({ plan, good, onShowStop }: Props) {
  const { reason, trade_off, do_not_travel } = plan.recommendation
  const [best] = plan.routes
  const breaks = requiredBreaks(best)
  return (
    <section aria-label="Recommendation" role={do_not_travel ? 'alert' : undefined}>
      <RecommendationSign plan={plan} />
      <ul className="mt-3 divide-y divide-slate-200 rounded-2xl bg-slate-100">
        <Fact icon="route" title={`Why ${best.label}`}>
          {reason} {!do_not_travel && trade_off}
        </Fact>
        {/* a longer drive needs a night's rest too, and gets a warning (lib/notes.ts) */}
        {breaks && !breaks.rests && !do_not_travel && (
          <Fact
            icon="pause"
            title={`30 min break by mile ${Math.floor(breaks.stops[0].mile)}`}
            below={<BreakStops route={best} mile={breaks.stops[0].mile} timezone={plan.origin.timezone} onShow={onShowStop} />}
          >
            US rules ask for it after 8 hours of driving. With it you arrive {formatTime(breaks.arrival, plan.destination.timezone)}.
          </Fact>
        )}
        {good && (
          <Fact icon="clock" title="Good time to leave" below={<StartHours plan={plan} route={good.route} />}>
            {good.until ? (
              <>
                {good.route.label} looks Low if you leave by <strong className="font-semibold text-ink">{formatTyped(good.until)}</strong>
                {good.next === null ? ', as far as the forecast map reaches.' : `. An hour later it turns ${RISK_LEVELS[good.next].label}.`}
              </>
            ) : (
              `Don't wait: an hour later ${good.route.label} looks ${good.next === null ? '' : RISK_LEVELS[good.next].label}.`
            )}
          </Fact>
        )}
      </ul>
    </section>
  )
}

export function RecommendationSign({ plan }: { plan: Plan }) {
  const { do_not_travel } = plan.recommendation
  const best = plan.routes[0]
  const risky = best.worst_risk === 'high' || best.worst_risk === 'severe'
  const tone = do_not_travel ? 'stop' : risky ? 'caution' : 'go'
  const title = do_not_travel ? 'Do not travel at this time' : `Take ${best.label}${risky ? ', with caution' : ''}`

  return (
    <div className={ANSWER[tone]}>
      <div className="p-4.5 short:p-4">
        <div className="flex items-center gap-3">
          {do_not_travel ? (
            <Icon name="warning" className="h-11 w-11" />
          ) : (
            <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ink text-2xl font-bold text-white">
              {best.id}
            </span>
          )}
          <h2 className="min-w-0 text-[1.75rem] leading-[1.1] font-bold tracking-[-0.04em] text-balance">{title}</h2>
        </div>
        {do_not_travel && <p className="mt-3 text-sm font-semibold">{best.label} is the least bad option, not a safe one.</p>}
        <p
          className={`text-sm leading-snug font-medium ${do_not_travel ? 'mt-1' : 'mt-3'} ${best.worst_risk === 'low' ? 'text-calm' : ''}`}
        >
          {riskVerdict(best)}
        </p>
        {!do_not_travel && (
          <>
            <dl className="mt-4 flex justify-between gap-4">
              <End name="Leave" iso={plan.departure_utc} stop={plan.origin} />
              <End name="Arrive" iso={best.arrival_utc} stop={plan.destination} right />
            </dl>
            <div className="relative my-2.5 h-[30px] short:my-1.5" aria-hidden="true">
              <div className="answer-road absolute inset-x-0 top-1/2 -mt-[3px] flex h-1.5 overflow-hidden rounded-full">
                {best.checkpoints.map((c, i) => (
                  <span
                    key={i}
                    style={{
                      flexGrow: c.to_mile - c.from_mile,
                      background: c.risk === 'low' ? 'var(--color-road)' : RISK_BY_KEY[c.risk].color,
                    }}
                  />
                ))}
              </div>
              <span className="answer-truck">
                <Icon name="van" className="h-4 w-4" />
              </span>
            </div>
            <p className="flex justify-between text-sm leading-tight font-semibold tabular-nums">
              <span>{best.duration_label} drive</span>
              <span>{formatMiles(best.distance_miles)}</span>
            </p>
          </>
        )}
      </div>
      <TakeAlong plan={plan} />
    </div>
  )
}

/** When and where the trip starts or ends, on the clock of that place. */
function End({ name, iso, stop, right }: { name: string; iso: string; stop: Stop; right?: boolean }) {
  const [day, time] = formatTime(iso, stop.timezone).split(', ') // "Sun", "3:30 PM MST"
  const [clock, half, zone] = time.split(' ')
  return (
    <div className={`min-w-0 ${right ? 'text-right' : ''}`}>
      <dt className="sr-only">{name}</dt>
      <dd>
        <span className="block text-[clamp(1.3rem,6.6vw,1.65rem)] leading-none font-bold tracking-[-0.035em] whitespace-nowrap tabular-nums">
          {clock}
          <span className="text-sm font-semibold tracking-normal max-[359px]:text-xs">
            {' '}
            {half} {zone}
          </span>
        </span>
        <span title={stop.label} className="mt-1.5 line-clamp-2 text-[13px] leading-tight text-balance wrap-anywhere opacity-70">
          {day}, {townOf(stop.label)}
        </span>
      </dd>
    </div>
  )
}

export function RoutesHeading() {
  return (
    <h2 className="flex items-baseline justify-between gap-3 text-lg leading-tight font-semibold">
      Routes <span className="text-[13px] font-normal tracking-normal text-slate-600">Lowest risk first</span>
    </h2>
  )
}

export function RankingRules({ routes }: { routes: Route[] }) {
  return (
    <details className="fold rounded-2xl bg-slate-100 text-[13px]">
      <summary className="px-4 py-3 text-sm font-semibold">How routes are ranked</summary>
      <div className="px-4 pb-4">
        <RankingTable routes={routes} />
        <p className="mt-3 text-xs leading-snug text-slate-600">
          Compared from top to bottom. The fastest route only wins when everything above is exactly equal. For the average, every mile
          counts: Low is 0, Moderate 1, High 2, Severe 3 and No Travel 4.
        </p>
      </div>
    </details>
  )
}
