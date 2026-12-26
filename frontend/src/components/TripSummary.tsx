import type { PlanRequest } from '../api/types'
import { formatPounds, formatTyped } from '../lib/format'
import { Icon } from './Icon'

/** The folded form: what was asked for, and a way back to change it or to stop the search. */
export function TripSummary({ trip, onEdit, onCancel }: { trip: PlanRequest; onEdit: () => void; onCancel?: () => void }) {
  return (
    <section
      aria-label="Your trip"
      className={`relative flex items-center gap-3 rounded-2xl py-2.5 pr-3 pl-4 inset-ring inset-ring-slate-300 ${onCancel ? '' : 'hover:bg-slate-50'}`}
    >
      {/* the two stops and the road between them, as in the form */}
      <span aria-hidden="true" className="flex shrink-0 flex-col items-center">
        <span className="h-2.5 w-2.5 rounded-full border-[3px] border-ink" />
        <span className="h-2.5 w-0.5 bg-ink" />
        <span className="h-2.5 w-2.5 rounded-[2px] bg-ink" />
      </span>
      <div className="min-w-0 flex-1">
        {/* on one line when both fit, else one below the other. An address gets two lines at most. */}
        <p
          title={`${trip.origin.label} to ${trip.destination.label}`}
          className="flex flex-wrap gap-x-[0.28em] text-[15px] leading-snug font-semibold tracking-[-0.02em]"
        >
          <span className="line-clamp-2 max-w-full wrap-anywhere">{trip.origin.label}</span>{' '}
          <span className="line-clamp-2 max-w-full wrap-anywhere">to {trip.destination.label}</span>
        </p>
        <p className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs leading-snug text-slate-600">
          <span>{formatTyped(trip.departure)}</span>
          <span>{formatPounds(trip.load_lb)}</span>
          <span>every {trip.interval_miles} mi</span>
        </p>
      </div>
      {onCancel ? (
        <button
          type="button"
          onClick={onCancel}
          className="min-h-9 shrink-0 rounded-full bg-slate-100 px-3.5 text-[13px] font-semibold hover:bg-slate-200 pointer-coarse:min-h-11"
        >
          Cancel
        </button>
      ) : (
        <>
          <Icon name="edit" className="mr-1 h-4 w-4 text-slate-600" />
          {/* the whole bar opens the form */}
          <button
            type="button"
            aria-label="Edit"
            title="Edit the trip"
            onClick={onEdit}
            className="absolute inset-0 cursor-pointer rounded-2xl"
          />
        </>
      )}
    </section>
  )
}
