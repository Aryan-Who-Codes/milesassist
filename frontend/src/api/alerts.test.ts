import { afterEach, expect, it, vi } from 'vitest'
import { makeCheckpoint, makeRoute } from '../test/plan'
import { fetchRoadAlerts } from './alerts'

const alert = (changes = {}) => ({
  event: 'High Wind Warning',
  severity: 'Severe',
  status: 'Actual',
  messageType: 'Alert',
  onset: '2027-01-10T12:00:00Z',
  effective: '2027-01-10T01:00:00Z',
  ends: '2027-01-10T20:00:00Z',
  expires: '2027-01-10T13:00:00Z',
  ...changes,
})

/** Answers with the alerts of the first place whose latitude matches. */
function serve(byLatitude: Record<string, object[] | number>) {
  const fetch = vi.fn(async (url: string) => {
    const answer = byLatitude[url.split('point=')[1].split('.')[0]] ?? []
    return typeof answer === 'number'
      ? new Response('', { status: answer })
      : new Response(JSON.stringify({ features: answer.map((properties) => ({ properties })) }))
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
afterEach(() => vi.unstubAllGlobals())

const route = makeRoute('A', {
  checkpoints: [40, 41, 42].map((lat, i) => makeCheckpoint({ lat, mile: i * 70, eta_utc: `2027-01-10T1${4 + i}:00:00Z` })),
})

it('joins the same warning at several places', async () => {
  serve({ 41: [alert()], 42: [alert({ ends: '2027-01-10T22:00:00Z' })] })
  expect(await fetchRoadAlerts(route)).toEqual([{ event: 'High Wind Warning', fromMile: 70, toMile: 140, ends: '2027-01-10T22:00:00Z' }])
})

it('only counts what is in force when the truck is there', async () => {
  serve({
    40: [alert({ onset: '2027-01-10T14:30:00Z' })], // starts after the truck has left
    41: [alert({ ends: '2027-01-10T14:59:00Z' })], // over before it comes
    42: [alert({ event: 'Ice Storm Warning', onset: null, ends: null, expires: '2027-01-10T16:00:00Z' })],
  })
  expect((await fetchRoadAlerts(route)).map((a) => a.event)).toEqual(['Ice Storm Warning'])
})

it('leaves out advisories, tests and cancelled warnings', async () => {
  serve({
    40: [alert({ event: 'Wind Advisory', severity: 'Moderate' }), alert({ status: 'Test' }), alert({ messageType: 'Cancel' })],
  })
  expect(await fetchRoadAlerts(route)).toEqual([])
})

it('uses the places that did answer', async () => {
  serve({ 40: 500, 41: [alert()] })
  expect(await fetchRoadAlerts(route)).toHaveLength(1)
})

it('asks for at most 12 places, with both ends', async () => {
  const fetch = serve({})
  const checkpoints = Array.from({ length: 200 }, (_, i) => makeCheckpoint({ lat: 30 + i / 10 }))
  await fetchRoadAlerts(makeRoute('A', { checkpoints }))
  expect(fetch).toHaveBeenCalledTimes(12)
  expect(fetch.mock.calls[0][0]).toContain('point=30.0000,')
  expect(fetch.mock.calls[11][0]).toContain('point=49.9000,')
})
