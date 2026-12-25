const URL = 'https://api.open-meteo.com/v1/forecast'
const PLACES_PER_REQUEST = 100

/** What the server needs, see `browser_request` in backend/trips/services/weather.py. */
export interface WeatherRequest {
  query: Record<string, string | number>
  places: [lat: number, lon: number][]
}

type Hourly = Record<string, (number | null)[]>

/** The same forecasts that the server asks for. They go back to it as they are, because the rating is the server's job. */
export async function fetchWeather({ query, places }: WeatherRequest, signal?: AbortSignal) {
  const batches = Array.from({ length: Math.ceil(places.length / PLACES_PER_REQUEST) }, (_, i) =>
    places.slice(i * PLACES_PER_REQUEST, (i + 1) * PLACES_PER_REQUEST),
  )
  const answers = await Promise.all(
    batches.map(async (batch) => {
      const params = new URLSearchParams({
        latitude: batch.map(([lat]) => lat.toFixed(2)).join(),
        longitude: batch.map(([, lon]) => lon.toFixed(2)).join(),
      })
      for (const [name, value] of Object.entries(query)) params.set(name, String(value))
      const timeout = AbortSignal.timeout(30_000)
      const response = await fetch(`${URL}?${params}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
      if (!response.ok) throw new Error(`Open-Meteo answered with HTTP ${response.status}`)
      const body: { hourly: Hourly } | { hourly: Hourly }[] = await response.json()
      const found = Array.isArray(body) ? body : [body] // a single place is not wrapped in a list
      if (found.length !== batch.length) throw new Error('Open-Meteo answered for the wrong number of places')
      return batch.map(([lat, lon], i) => ({ lat, lon, hourly: found[i].hourly }))
    }),
  )
  return answers.flat()
}
