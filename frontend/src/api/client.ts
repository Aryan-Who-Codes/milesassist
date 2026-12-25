import type { Place, Plan, PlanRequest } from './types'

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

/** `code` is the API's error code, or 'timeout' / 'network' when there was no answer. */
export class ApiError extends Error {
  code: string
  details: Record<string, unknown>

  constructor(code: string, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
  }
}

async function request<T>(path: string, timeoutMs: number, options: RequestInit = {}): Promise<T> {
  const timeout = AbortSignal.timeout(timeoutMs)
  let response: Response
  try {
    response = await fetch(BASE + path, {
      ...options,
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    })
  } catch (error) {
    if (options.signal?.aborted) throw error // cancelled by us, not a problem to report
    if (timeout.aborted) throw new ApiError('timeout', 'The server took too long to answer. Please try again.')
    if (!navigator.onLine) throw new ApiError('offline', 'Planning needs a connection. Try again when you are back online.')
    throw new ApiError('network', 'Could not reach the server. Check your connection and try again.')
  }

  const body = await response.json().catch(() => null)
  if (response.ok && body) return body as T
  const error = body?.error ?? {}
  throw new ApiError(
    error.code ?? 'internal_error',
    error.message ?? `The server answered with an error (HTTP ${response.status}).`,
    error.details,
  )
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const path = `/api/places/?q=${encodeURIComponent(query)}`
  return (await request<{ results: Place[] }>(path, 15_000, { signal })).results
}

// Usually 5 to 20 seconds. A sleeping server and a busy weather service can each add a minute.
export function planTrip(trip: PlanRequest, signal?: AbortSignal): Promise<Plan> {
  return request<Plan>('/api/trips/plan/', 180_000, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(trip),
    signal,
  })
}

export function pingServer(timeoutMs: number): Promise<{ status: string }> {
  return request('/api/health/', timeoutMs)
}
