import { expect, it } from 'vitest'
import { makeCheckpoint, makePlan, makeRoute } from '../test/plan'
import { betterDeparture, goodDeparture } from './betterDeparture'

/** Two hours of driving through two squares. `risks` has one digit per hour for the second square. */
function stormyPlan(risks: string, changes = {}) {
  const checkpoints = [
    makeCheckpoint({ lat: 40.05, lon: -89.95 }),
    makeCheckpoint({ lat: 41.05, lon: -89.95, eta_utc: '2027-01-10T16:00:00Z' }),
  ]
  return makePlan({
    routes: [makeRoute('A', { worst_risk: 'severe', checkpoints, ...changes })],
    heatmap: {
      cell_degrees: 0.1,
      hours: 48,
      cells: [
        { lat: 40.05, lon: -89.95, risk: '0'.repeat(49), cause: '-'.repeat(49) },
        { lat: 41.05, lon: -89.95, risk: risks.padEnd(49, '3'), cause: '-'.repeat(49) },
      ],
    },
  })
}

it('finds the first hour with the lowest risk on the road', () => {
  // The truck is in the second square 2 hours after leaving: hour 6 is Moderate, hour 9 is the first Low one.
  const better = betterDeparture(stormyPlan('0033331330'))
  expect(better).toMatchObject({ hoursLater: 7, worst: 0, departure: '2027-01-10T15:00' }) // 8 AM in Chicago, plus 7
  expect(better?.route.id).toBe('A')
})

it('names the fastest of the calm routes', () => {
  const plan = stormyPlan('0033331330')
  const faster = { ...plan.routes[0], id: 'B', duration_seconds: 7000 }
  expect(betterDeparture({ ...plan, routes: [...plan.routes, faster] })?.route.id).toBe('B')
})

it('says nothing when it is calm now, when later is no better, or when a forecast is missing', () => {
  expect(betterDeparture(stormyPlan('0000000000', { worst_risk: 'low' }))).toBeNull()
  expect(betterDeparture(stormyPlan('3333333333'))).toBeNull()
  expect(betterDeparture(stormyPlan('333---'))).toBeNull()
  expect(betterDeparture({ ...stormyPlan('0000000000'), heatmap: null })).toBeNull()
})

it('says how long a calm road stays calm', () => {
  const calm = (risks: string) => goodDeparture(stormyPlan(risks, { worst_risk: 'low' }))
  // In the second square 2 hours after leaving: hours 2 to 5 are Low, so the last calm start is 3 hours later.
  expect(calm('0000001')).toMatchObject({ until: '2027-01-10T11:00', next: 1 })
  expect(calm('0003')).toMatchObject({ until: null, next: 3 })
  expect(calm('0'.repeat(49))).toMatchObject({ until: '2027-01-12T06:00', next: null }) // 46 hours later is the end of the map
  expect(calm('000-')).toBeNull()
  expect(goodDeparture(stormyPlan('0000'))).toBeNull() // not calm now
})
