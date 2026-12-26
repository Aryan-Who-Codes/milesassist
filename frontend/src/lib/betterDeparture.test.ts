import { expect, it } from 'vitest'
import { makeCheckpoint, makePlan, makeRoute } from '../test/plan'
import { betterDeparture, goodDeparture, levelsByStart } from './betterDeparture'

/** Two hours of driving through two squares. `risks` has one digit per hour for the second square. */
function stormyPlan(risks: string, changes = {}) {
  const checkpoints = [
    makeCheckpoint({ lat: 40.05, lon: -89.95 }),
    makeCheckpoint({ lat: 41.05, lon: -89.95, eta_utc: '2027-01-10T16:00:00Z', from_mile: 50, to_mile: 100 }),
  ]
  return makePlan({
    routes: [
      makeRoute('A', {
        worst_risk: 'severe',
        miles_by_risk: { low: 50, moderate: 0, high: 0, severe: 50, no_travel: 0 },
        checkpoints,
        ...changes,
      }),
    ],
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

/** 100 miles in five checkpoints of 20 miles, all in one hour's reach. `now` and `later` have the level of each. */
function manyMiles(now: string, later: string) {
  const checkpoints = [...now].map((_, i) => makeCheckpoint({ lat: 40.05 + i, lon: -89.95, from_mile: i * 20, to_mile: i * 20 + 20 }))
  const cells = [...now].map((level, i) => ({ lat: 40.05 + i, lon: -89.95, risk: level + later[i].repeat(48), cause: '-'.repeat(49) }))
  const at = (level: string) => [...now].filter((l) => l === level).length * 20
  const miles_by_risk = { low: at('0'), moderate: at('1'), high: at('2'), severe: at('3'), no_travel: at('4') }
  return makePlan({
    routes: [makeRoute('A', { worst_risk: 'severe', miles_by_risk, checkpoints })],
    heatmap: { cell_degrees: 0.1, hours: 48, cells },
  })
}

it('also finds a start with far fewer miles at the same worst level', () => {
  expect(betterDeparture(manyMiles('33333', '30000'))).toMatchObject({ hoursLater: 1, worst: 3, miles: 20, now: { worst: 3, miles: 100 } })
})

it('counts the levels below when the worst one stays the same', () => {
  expect(betterDeparture(manyMiles('32222', '30000'))).toMatchObject({ worst: 3, miles: 20 })
  expect(betterDeparture(manyMiles('32000', '32222'))).toBeNull()
})

it('needs less risk than the ratings on screen, not only than the squares', () => {
  const plan = manyMiles('33333', '33300')
  plan.routes[0].miles_by_risk = { low: 40, moderate: 0, high: 0, severe: 60, no_travel: 0 }
  expect(betterDeparture(plan)).toBeNull()
})

it('has a level for every hour the driver could leave', () => {
  const plan = stormyPlan('0033331330')
  const levels = levelsByStart(plan, plan.routes[0])
  expect(levels.length).toBeGreaterThan(3)
  expect(new Set(levels).size).toBeGreaterThan(1)
  const same = stormyPlan('0'.repeat(49), { worst_risk: 'low' })
  expect(levelsByStart(same, same.routes[0])).toEqual([]) // nothing to see
})
