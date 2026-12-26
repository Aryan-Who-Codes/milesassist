import type { Plan } from '../api/types'
import type { BetterDeparture } from '../lib/betterDeparture'
import { formatMiles, formatTyped } from '../lib/format'
import { RISK_LEVELS } from '../lib/risk'
import { Icon } from './Icon'
import { StartHours } from './StartHours'

/** A personal tip: for this truck and this trip, a later start would have calmer weather. */
export function BetterDepartureCard({ plan, better, onPlan }: { plan: Plan; better: BetterDeparture; onPlan: () => void }) {
  const { hoursLater, departure, route, worst, miles, now } = better
  const level = RISK_LEVELS[worst].label
  return (
    <section aria-label="A better time to leave" className="rounded-2xl bg-slate-100 p-4">
      <h2 className="flex items-center gap-2 text-[15px] leading-tight font-semibold">
        <Icon name="clock" className="h-[18px] w-[18px]" /> A better time to leave
      </h2>
      <p className="mt-1.5 text-[13px] leading-snug text-slate-600">
        Leave <strong className="text-ink">{formatTyped(departure)}</strong>, {hoursLater} h later, and{' '}
        {worst === 0
          ? `${route.label} looks Low the whole way`
          : worst < now.worst
            ? `the worst on ${route.label} looks ${level}`
            : `${route.label} looks ${level} for about ${formatMiles(Math.max(1, miles))} instead of ${formatMiles(now.miles)}`}
        .
      </p>
      <StartHours plan={plan} route={route} picked={hoursLater} />
      <button
        type="button"
        onClick={onPlan}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-sign-go px-4 text-sm font-semibold text-on-sign hover:opacity-90"
      >
        Plan for that time
        <Icon name="next" className="h-[18px] w-[18px]" />
      </button>
    </section>
  )
}
