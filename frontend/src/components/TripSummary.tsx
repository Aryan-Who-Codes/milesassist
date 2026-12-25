import { useEffect, useState } from 'react'
import type { PlanRequest } from '../api/types'
import { formatPounds, formatTyped } from '../lib/format'
import { Icon } from './Icon'

const LINK = 'font-medium text-blue-800 underline-offset-2 hover:underline pointer-coarse:min-h-11'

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
        <p className="mt-1 flex gap-x-4 text-sm empty:hidden">
          {!onCancel && location.hash && <CopyLink />}
          {!onCancel && (
            <button type="button" onClick={() => window.print()} className={LINK}>
              Print trip sheet
            </button>
          )}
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

/** The address holds the whole trip (lib/tripLink.ts), so this is all that sharing needs. */
function CopyLink() {
  const [answer, setAnswer] = useState('')
  useEffect(() => {
    if (!answer) return
    const timer = setTimeout(() => setAnswer(''), 3000)
    return () => clearTimeout(timer)
  }, [answer])
  const copy = () =>
    navigator.clipboard.writeText(location.href).then(
      () => setAnswer('Link copied'),
      () => setAnswer('Copy it from the address bar'),
    )
  return (
    <button type="button" onClick={copy} className={LINK}>
      <span aria-live="polite">{answer || 'Copy link'}</span>
    </button>
  )
}
