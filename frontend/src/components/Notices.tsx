import { useEffect, useState } from 'react'
import type { ApiError } from '../api/client'
import { useJustOver } from '../hooks/useJustOver'
import type { WakeState } from '../hooks/useServerWake'
import type { IconName } from '../lib/icons'
import { Message, Spinner, type Tone } from './Message'
import { SignSkeleton } from './Skeletons'

interface Problem {
  tone: Tone
  icon?: IconName
  title: string
  retry?: boolean // the same request can work the next time
}

/** A trip that has to be changed is a warning: nothing is broken. For the rest the driver can only try again, or not even that. */
const PROBLEMS: Record<string, Problem> = {
  invalid_request: { tone: 'warning', title: 'Please check the trip' },
  no_route: { tone: 'warning', icon: 'route', title: 'No truck route found' },
  forecast_unavailable: { tone: 'warning', icon: 'calendar', title: 'The forecast does not reach that far' },
  rate_limited: { tone: 'warning', icon: 'hourglass', title: 'Too many requests right now', retry: true },
  weather_needed: { tone: 'warning', icon: 'hourglass', title: 'Too many requests right now', retry: true },
  upstream_timeout: { tone: 'error', title: 'A service took too long', retry: true },
  upstream_error: { tone: 'error', title: 'A service had a problem', retry: true },
  upstream_auth: { tone: 'error', title: 'Server setup problem' },
  not_configured: { tone: 'error', title: 'Server setup problem' },
  timeout: { tone: 'error', title: 'The server took too long', retry: true },
  network: { tone: 'error', icon: 'offline', title: 'Could not reach the server', retry: true },
  offline: { tone: 'error', icon: 'offline', title: 'You are offline', retry: true },
}
const UNKNOWN_PROBLEM: Problem = { tone: 'error', title: 'Something went wrong', retry: true }

export function PlanProblem({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  const { tone, icon, title, retry } = PROBLEMS[error.code] ?? UNKNOWN_PROBLEM
  return (
    <Message tone={tone} icon={icon} title={title} action={retry ? { label: 'Try again', onClick: onRetry } : undefined}>
      {error.message}
    </Message>
  )
}

/** The connection and the server, one message at a time: without a connection the server doesn't matter. */
export function ConnectionMessage({ online, wake, hasPlan }: { online: boolean; wake: WakeState; hasPlan: boolean }) {
  const backOnline = useJustOver(!online)
  const serverIsBack = useJustOver(wake === 'waking' || wake === 'unreachable')
  if (!online) {
    return (
      <Message tone="warning" icon="offline" title="You are offline">
        {hasPlan
          ? 'This plan stays here as long as the page is open, but its forecast can be out of date.'
          : 'You can plan a trip when the connection is back. What you typed stays here.'}
      </Message>
    )
  }
  if (wake === 'waking') {
    return (
      <Message tone="busy" title="The server is waking up">
        It sleeps when nobody uses it and can take a minute to start. Fill in the trip meanwhile.
      </Message>
    )
  }
  if (wake === 'unreachable') {
    return (
      <Message tone="error" title="The server is not answering" action={{ label: 'Reload the page', onClick: () => location.reload() }}>
        Check your connection first.
      </Message>
    )
  }
  if (backOnline) return <Message tone="success" title="You are back online" />
  if (serverIsBack) return <Message tone="success" title="The server is ready" />
  return null
}

const SLOW_AFTER_S = 25

/** The sign that is on its way, and the progress in the place of its explanation. */
export function LoadingPlan() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div>
      <SignSkeleton />
      <div className="mt-3 flex min-h-[5.875rem] gap-3 text-[13px] leading-snug text-slate-600">
        <Spinner />
        <div>
          <p className="mb-0.5 text-sm font-semibold text-ink">
            Finding truck routes and checking the forecast…{' '}
            <span className="font-normal text-slate-600 tabular-nums" aria-hidden="true">
              {seconds} s
            </span>
          </p>
          <p>
            {seconds < SLOW_AFTER_S
              ? 'Long trips take 10 to 20 seconds.'
              : 'Still working. It takes longer when the server was asleep or the weather service is busy.'}
          </p>
        </div>
      </div>
    </div>
  )
}
