import { type ReactNode, useEffect, useState } from 'react'
import type { ApiError } from '../api/client'
import type { WakeState } from '../hooks/useServerWake'
import { Icon } from './Icon'
import { SignSkeleton } from './Skeletons'

const TITLES: Record<string, string> = {
  invalid_request: 'Please check the trip',
  no_route: 'No truck route found',
  forecast_unavailable: 'The forecast does not reach that far',
  rate_limited: 'Too many requests right now',
  upstream_timeout: 'A service took too long',
  upstream_error: 'A service had a problem',
  upstream_auth: 'Server setup problem',
  not_configured: 'Server setup problem',
  timeout: 'The server took too long',
  network: 'Could not reach the server',
  offline: 'You are offline',
}

const WORTH_RETRYING = ['rate_limited', 'upstream_timeout', 'upstream_error', 'internal_error', 'timeout', 'network', 'offline']

export function ErrorAlert({ error, onRetry }: { error: ApiError; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-4 text-red-950">
      <h2 className="font-bold">{TITLES[error.code] ?? 'Something went wrong'}</h2>
      <p className="mt-1 text-sm">{error.message}</p>
      {WORTH_RETRYING.includes(error.code) && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 min-h-11 rounded-lg border border-red-700 px-4 text-sm font-semibold text-red-900 hover:bg-red-100"
        >
          Try again
        </button>
      )}
    </div>
  )
}

export function ServerWakeBanner({ state }: { state: WakeState }) {
  if (state === 'waking') {
    return (
      <Note role="status">
        <strong>The server is waking up.</strong> It sleeps when nobody uses it and can take a minute to start. This page keeps checking, so
        fill in the trip meanwhile.
      </Note>
    )
  }
  if (state === 'unreachable') {
    return (
      <Note role="status">
        <strong>The server is not answering.</strong> Check your connection and reload the page.
      </Note>
    )
  }
  return null
}

export function OfflineBanner({ hasPlan }: { hasPlan: boolean }) {
  return (
    <Note role="status">
      <strong>You are offline.</strong>{' '}
      {hasPlan
        ? 'This plan stays here as long as the page is open, but its forecast can be out of date.'
        : 'You can plan a trip when the connection is back. What you typed stays here.'}
    </Note>
  )
}

export function Note({ children, role }: { children: ReactNode; role?: string }) {
  return (
    <div role={role} className={`flex gap-2.5 rounded-lg p-3 text-[15px] leading-snug text-ink ${role ? 'bg-slate-100' : 'bg-warn-soft'}`}>
      {/* a status message is news, not a warning */}
      {!role && <Icon name="warning" className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />}
      <p>{children}</p>
    </div>
  )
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
      <div className="mt-3 flex min-h-[5.875rem] gap-3 text-[15px] leading-normal text-slate-700">
        <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-[3px] border-slate-300 border-t-sign-go" aria-hidden="true" />
        <div>
          <p className="font-semibold text-ink">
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
