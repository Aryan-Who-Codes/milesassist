import { useEffect, useState } from 'react'
import { Icon } from './Icon'

const ACTION = 'flex min-h-11 flex-1 items-center justify-center gap-2 px-2 text-[13px] font-semibold hover:bg-current/10'

/** The two ways to take the answer along: as a link, or on paper. */
export function TakeAlong() {
  return (
    <div className="flex divide-x divide-current/15 border-t border-current/15">
      {location.hash && <CopyLink />}
      <button type="button" onClick={() => window.print()} className={ACTION}>
        <Icon name="print" className="h-4 w-4" />
        Print trip sheet
      </button>
    </div>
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
    <button type="button" onClick={copy} className={ACTION}>
      <Icon name={answer ? 'check' : 'link'} className="h-4 w-4" />
      <span aria-live="polite">{answer || 'Copy link'}</span>
    </button>
  )
}
