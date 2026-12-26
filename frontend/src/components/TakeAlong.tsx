import { useEffect, useState } from 'react'
import type { Plan } from '../api/types'
import { useNow } from '../hooks/useNow'
import { calendarFile, canRemind } from '../lib/calendar'
import { Icon } from './Icon'

const ACTION = 'flex min-h-11 flex-auto items-center justify-center gap-1.5 px-1 text-[13px] font-semibold hover:bg-current/10'

/** The ways to take the answer along: as a link, in the calendar, or on paper. */
export function TakeAlong({ plan }: { plan: Plan }) {
  const [saved, setSaved] = useState<Plan | null>(null)
  const later = canRemind(plan, useNow().getTime())
  function remind() {
    download('trip.ics', calendarFile(plan, location.href))
    setSaved(plan)
  }
  return (
    <>
      <div className="flex divide-x divide-current/15 border-t border-current/15">
        {location.hash && <CopyLink />}
        {later && (
          <button type="button" onClick={remind} title="Add the trip to your calendar" className={ACTION}>
            <Icon name="remind" className="h-4 w-4" />
            Remind me
          </button>
        )}
        <button type="button" onClick={() => window.print()} className={ACTION}>
          <Icon name="print" className="h-4 w-4" />
          {later ? 'Print' : 'Print trip sheet'}
        </button>
      </div>
      <p role="status" className="border-t border-current/15 px-4 py-3 text-[13px] leading-snug empty:hidden">
        {saved === plan &&
          'Open trip.ics to add the trip to your calendar. It reminds you 1 hour before you leave, with a link that checks the weather again.'}
      </p>
    </>
  )
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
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
    <button type="button" onClick={copy} className={ACTION}>
      <Icon name={answer ? 'check' : 'link'} className="h-4 w-4" />
      <span aria-live="polite">{answer || 'Copy link'}</span>
    </button>
  )
}
