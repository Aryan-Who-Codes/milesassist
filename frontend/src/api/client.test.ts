import { describe, expect, it, vi } from 'vitest'
import { planTrip, searchPlaces } from './client'
import type { PlanRequest } from './types'

const TRIP = { load_lb: 42000 } as PlanRequest

function stubFetch(answer: () => Promise<Response>) {
  const fetch = vi.fn((_url: string, _options: RequestInit) => answer())
  vi.stubGlobal('fetch', fetch)
  return fetch
}
const json =
  (body: unknown, status = 200) =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }))

/** Like the real fetch: fails when the signal says so. */
const never = (_url: string, { signal }: RequestInit) =>
  new Promise<Response>((_, reject) => {
    if (signal!.aborted) reject(signal!.reason)
    signal!.addEventListener('abort', () => reject(signal!.reason))
  })

describe('API client', () => {
  it('sends the trip as JSON', async () => {
    const fetch = stubFetch(json({ routes: [] }))
    expect(await planTrip(TRIP)).toEqual({ routes: [] })
    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/trips/plan/')
    expect(options.method).toBe('POST')
    expect(options.body).toBe('{"load_lb":42000}')
  })

  describe('when the weather of the server is used up', () => {
    const needed = { code: 'weather_needed', message: 'Used up.', details: { query: { forecast_days: 3 }, places: [[40, -90]] } }
    const serve = (openMeteo: () => Response) => {
      const fetch = vi.fn(async (url: string, options: RequestInit) => {
        if (url.startsWith('https://api.open-meteo.com')) return openMeteo()
        const hasWeather = 'weather' in JSON.parse(options.body as string)
        return new Response(JSON.stringify(hasWeather ? { routes: [] } : { error: needed }), { status: hasWeather ? 200 : 429 })
      })
      vi.stubGlobal('fetch', fetch)
      return fetch
    }

    it('fetches it here and sends it with the trip', async () => {
      const fetch = serve(() => new Response(JSON.stringify({ hourly: { rain: [0] } })))
      expect(await planTrip(TRIP)).toEqual({ routes: [] })
      expect(fetch.mock.calls[1][0]).toBe('https://api.open-meteo.com/v1/forecast?latitude=40.00&longitude=-90.00&forecast_days=3')
      expect(JSON.parse(fetch.mock.calls[2][1].body as string)).toEqual({
        load_lb: 42000,
        weather: [{ lat: 40, lon: -90, hourly: { rain: [0] } }],
      })
    })

    it('says so when that fails too', async () => {
      serve(() => new Response('', { status: 429 }))
      await expect(planTrip(TRIP)).rejects.toMatchObject({ code: 'rate_limited' })
    })
  })

  it('escapes the search text', async () => {
    const fetch = stubFetch(json({ results: [{ title: 'Dallas, TX' }] }))
    expect(await searchPlaces('Dallas, TX & more')).toEqual([{ title: 'Dallas, TX' }])
    expect(fetch.mock.calls[0][0]).toBe('/api/places/?q=Dallas%2C%20TX%20%26%20more')
  })

  it("passes on the server's message", async () => {
    stubFetch(json({ error: { code: 'invalid_request', message: 'Not valid.', details: { load_lb: ['Too heavy.'] } } }, 400))
    await expect(planTrip(TRIP)).rejects.toMatchObject({
      code: 'invalid_request',
      message: 'Not valid.',
      details: { load_lb: ['Too heavy.'] },
    })
  })

  it('copes with an error page that is not JSON', async () => {
    stubFetch(() => Promise.resolve(new Response('<h1>Bad gateway</h1>', { status: 502 })))
    await expect(planTrip(TRIP)).rejects.toMatchObject({ code: 'internal_error', message: 'The server answered with an error (HTTP 502).' })
  })

  it('reports a lost connection', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))
    await expect(planTrip(TRIP)).rejects.toMatchObject({ code: 'network' })
  })

  it('reports a timeout', async () => {
    vi.stubGlobal('fetch', never)
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('', 'TimeoutError')))
    await expect(planTrip(TRIP)).rejects.toMatchObject({ code: 'timeout' })
    expect(timeout).toHaveBeenCalledWith(180_000)
    timeout.mockRestore()
  })

  it('does not report a cancelled request as a problem', async () => {
    vi.stubGlobal('fetch', never)
    const controller = new AbortController()
    const plan = planTrip(TRIP, controller.signal)
    controller.abort()
    await expect(plan).rejects.toHaveProperty('name', 'AbortError')
  })
})
