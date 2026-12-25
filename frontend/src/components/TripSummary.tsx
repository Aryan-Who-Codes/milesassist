import type { PlanRequest } from '../api/types'
import { formatPounds, formatTyped } from '../lib/format'
import { Icon } from './Icon'

/** The folded form: what was asked for, and a way back to change it or to stop the search. */
export function TripSummary({ trip, onEdit, onCancel }: { trip: PlanRequest; onEdit: () => void; onCancel?: () => void }) {
  return (
    <section aria-label="Your trip" className="flex items-center justify-between gap-3 border-y border-slate-200 py-3">
      <div className="min-w-0">
        <p className="text-lg leading-snug font-bold text-balance">
          {trip.origin.label} → {trip.destination.label}
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-4 text-sm text-slate-600">
          <span>{formatTyped(trip.departure)}</span>
          <span>{formatPounds(trip.load_lb)}</span>
          <span>every {trip.interval_miles} mi</span>
        </p>
      </div>
      <button
        type="button"
        onClick={onCancel ?? onEdit}
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-md bg-slate-100 px-4 text-[15px] font-bold hover:bg-slate-200"
      >
        {!onCancel && <Icon name="edit" className="-mt-0.5 h-[18px] w-[18px]" />}
        {onCancel ? 'Cancel' : 'Edit'}
      </button>
    </section>
  )
}
