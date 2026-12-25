import type { Plan, Route } from '../api/types'
import { requiredBreaks } from '../lib/breaks'
import { formatTime } from '../lib/format'
import { riskVerdict } from '../lib/notes'
import { Icon } from './Icon'
import { RankingTable } from './RankingTable'

// The colours of US road signs: green shows the way, yellow warns, red stops.
const SIGNS = {
  go: 'bg-sign-go text-on-sign',
  caution: 'bg-sign-warn text-on-warn',
  stop: 'bg-sign-stop text-on-sign',
}

/** Answers "which way, and is it safe?" first. The reasoning comes after. */
export function RecommendationBanner({ plan }: { plan: Plan }) {
  const { reason, trade_off, do_not_travel } = plan.recommendation
  const breaks = requiredBreaks(plan.routes[0])
  return (
    <section aria-label="Recommendation" role={do_not_travel ? 'alert' : undefined}>
      <RecommendationSign plan={plan} />
      <p className="mt-3 text-[15px] leading-normal text-slate-700">
        {!do_not_travel && 'Why: '}
        {reason}
      </p>
      {trade_off && !do_not_travel && <p className="mt-1 text-[15px] leading-normal text-slate-700">{trade_off}</p>}
      {/* a longer drive needs a night's rest too, and gets a warning (lib/notes.ts) */}
      {breaks && !breaks.rests && !do_not_travel && (
        <p className="mt-1 text-[15px] leading-normal text-slate-700">
          US rules ask for a 30 min break after 8 hours of driving, so by mile {Math.floor(breaks.stops[0].mile)}. With it you arrive{' '}
          {formatTime(breaks.arrival, plan.destination.timezone)}.
        </p>
      )}
    </section>
  )
}

export function RecommendationSign({ plan }: { plan: Plan }) {
  const { do_not_travel } = plan.recommendation
  const best = plan.routes[0]
  const risky = best.worst_risk === 'high' || best.worst_risk === 'severe'
  const sign = SIGNS[do_not_travel ? 'stop' : risky ? 'caution' : 'go']
  const title = do_not_travel ? 'Do not travel at this time' : `Take ${best.label}${risky ? ', with caution' : ''}`

  return (
    <div className={`road-sign ${sign}`}>
      <div>
        <div className="flex items-center gap-3.5">
          {do_not_travel ? (
            <Icon name="warning" className="h-11 w-11" />
          ) : (
            // White like the route shields on real signs. The route's own colour would fight with the green.
            <span
              aria-hidden="true"
              className={`grid h-12 w-12 shrink-0 place-items-center rounded-lg pt-1 text-3xl font-extrabold ${risky ? 'text-on-warn' : 'text-sign-go'}`}
              style={{ background: '#fff' }}
            >
              {best.id}
            </span>
          )}
          <h2 className="text-[1.7rem] leading-[1.1] font-extrabold tracking-tight text-balance">{title}</h2>
        </div>
        {do_not_travel ? (
          <p className="mt-3 text-base font-semibold">{best.label} is the least bad option, not a safe one.</p>
        ) : (
          <dl className="mt-3.5 flex flex-wrap items-end gap-x-8 gap-y-2">
            <div>
              <dt className="skeleton-skip flex items-center gap-1.5 text-sm">
                <Icon name="clock" className="-mt-0.5 h-4 w-4" /> Drive
              </dt>
              <dd className="text-2xl leading-tight font-bold">{best.duration_label}</dd>
            </div>
            <div>
              <dt className="skeleton-skip flex items-center gap-1.5 text-sm">
                <Icon name="flag" className="-mt-0.5 h-4 w-4" /> Arrive
              </dt>
              <dd className="text-2xl leading-tight font-bold">{formatTime(best.arrival_utc, plan.destination.timezone)}</dd>
            </div>
          </dl>
        )}
        <p className="mt-2.5 text-base leading-snug font-medium">{riskVerdict(best)}</p>
      </div>
    </div>
  )
}

export function RoutesHeading() {
  return (
    <h2 className="flex items-baseline justify-between gap-3 text-lg leading-tight font-bold">
      Routes <span className="text-sm font-medium text-slate-600">Lowest risk first</span>
    </h2>
  )
}

export function RankingRules({ routes }: { routes: Route[] }) {
  return (
    <details className="text-sm text-slate-700">
      <summary className="cursor-pointer py-0.5 font-medium underline-offset-2 hover:underline pointer-coarse:py-3">
        How routes are ranked
      </summary>
      <RankingTable routes={routes} />
      <p className="mt-2">
        Fewest No Travel miles first, then fewest Severe miles, fewest High miles and lowest average risk. The fastest route only wins when
        all of these are exactly equal.
      </p>
      <p className="mt-1">For the average, every mile counts: Low is 0, Moderate 1, High 2, Severe 3 and No Travel 4.</p>
    </details>
  )
}
