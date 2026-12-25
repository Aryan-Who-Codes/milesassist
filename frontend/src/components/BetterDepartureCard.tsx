import type { BetterDeparture, GoodDeparture } from '../lib/betterDeparture'
import { formatMiles, formatTyped } from '../lib/format'
import { RISK_LEVELS } from '../lib/risk'
import { Icon } from './Icon'

/** A personal tip: for this truck and this trip, a later start would have calmer weather. */
export function BetterDepartureCard({ better, onPlan }: { better: BetterDeparture; onPlan: () => void }) {
  const { hoursLater, departure, route, worst, miles, now } = better
  const level = RISK_LEVELS[worst].label
  return (
    <section aria-label="A better time to leave" className="rounded-2xl border-2 border-go p-3.5">
      <h2 className="flex items-center gap-2 text-[17px] leading-tight font-bold">
        <Icon name="clock" className="-mt-0.5 h-5 w-5 text-go" /> A better time to leave
      </h2>
      <p className="mt-1.5 text-[15px] leading-snug text-slate-700">
        Leave <strong className="text-ink">{formatTyped(departure)}</strong>, {hoursLater} h later, and{' '}
        {worst === 0
          ? `${route.label} looks Low the whole way`
          : worst < now.worst
            ? `the worst on ${route.label} looks ${level}`
            : `${route.label} looks ${level} for about ${formatMiles(Math.max(1, miles))} instead of ${formatMiles(now.miles)}`}
        .
      </p>
      <button
        type="button"
        onClick={onPlan}
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-sign-go px-4 pt-0.5 text-[15px] font-bold text-on-sign hover:bg-[#004f3d]"
      >
        Plan for that time
        <Icon name="next" className="-mt-0.5 h-[18px] w-[18px]" />
      </button>
    </section>
  )
}

/** The road is calm now: how much time there is before that changes. */
export function GoodDepartureNote({ good }: { good: GoodDeparture }) {
  const { route, until, next } = good
  const worse = next === null ? '' : RISK_LEVELS[next].label
  return (
    <section aria-label="A good time to leave" className="flex gap-2.5 rounded-2xl bg-go-soft p-3.5 text-[15px] leading-snug text-ink">
      <Icon name="check" className="h-5 w-5 stroke-3 text-go" />
      <p>
        <strong>Good time to leave.</strong>{' '}
        {until ? (
          <>
            {route.label} looks Low if you leave by <strong>{formatTyped(until)}</strong>
            {worse ? `. An hour later it turns ${worse}.` : ', as far as the forecast map reaches.'}
          </>
        ) : (
          `Don't wait: an hour later ${route.label} looks ${worse}.`
        )}
      </p>
    </section>
  )
}
