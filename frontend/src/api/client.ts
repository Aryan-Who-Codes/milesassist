import { fetchWeather, type WeatherRequest } from './weather'
import type { Place, Plan, PlanRequest, TruckStop } from './types'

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

export async function findTruckStops({ lat, lon }: { lat: number; lon: number }, signal?: AbortSignal): Promise<TruckStop[]> {
  const path = `/api/truck-stops/?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`
  return (await request<{ results: TruckStop[] }>(path, 20_000, { signal })).results
}

// Usually 5 to 20 seconds. A sleeping server and a busy weather service can each add a minute.
export async function planTrip(trip: PlanRequest, signal?: AbortSignal): Promise<Plan> {
  const plan = (body: object) =>
    request<Plan>('/api/trips/plan/', 180_000, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  try {
    return await plan(trip)
  } catch (error) {
    // The server shares its weather allowance with strangers. When it is used up, this browser brings the weather.
    if (!(error instanceof ApiError) || error.code !== 'weather_needed') throw error
    const weather = await fetchWeather(error.details as unknown as WeatherRequest, signal).catch(() => null)
    signal?.throwIfAborted()
    if (!weather)
      throw new ApiError(
        'rate_limited',
        'The free weather service is busy. Please try again in a minute, or choose weather every 25 or 50 miles.',
      )
    return plan({ ...trip, weather })
  }
}

export function pingServer(timeoutMs: number): Promise<{ status: string }> {
  return request('/api/health/', timeoutMs)
}
