import { describe, expect, it } from 'vitest'
import type { Place } from '../api/types'
import { makeCheckpoint, makePlan, makeRoute } from '../test/plan'
import { addDays, clockAt, departurePresets, nextFullHour, timesOn, weekday } from './clock'
import { formatDuration, formatMiles, formatSliderTime, formatTime, formatTyped, zoneName, formatWind, formatTick, townOf } from './format'
import { pointsAlong, tagPosition, truckPose, timeAt } from './geo'
import { overweightNote, planNotes, riskVerdict } from './notes'
import { RISK_LEVELS, routeColor } from './risk'
import { loadTruck, saveTruck } from './savedTruck'
import { HeatmapTimeline, UNKNOWN, worstByHour } from './timeline'
import { MAX_WEIGHT_LB, parseWeight, type TripFormValues, validateTrip } from './validate'

const CHICAGO = 'America/Chicago'

describe('risk levels', () => {
  it('go from Low to No Travel, and the index is the level', () => {
    expect(RISK_LEVELS.map((r) => r.key)).toEqual(['low', 'moderate', 'high', 'severe', 'no_travel'])
    expect(RISK_LEVELS.map((r) => r.level)).toEqual([0, 1, 2, 3, 4])
  })

  it('never rely on colour alone', () => {
    expect(new Set(RISK_LEVELS.map((r) => r.glyph)).size).toBe(5)
  })
})

describe('format', () => {
  it('finds the town in an address', () => {
    expect(townOf('12500 E Martin Luther King Junior Blvd, Denver, CO 80207')).toBe('Denver, CO')
    expect(townOf('Truth or Consequences, NM')).toBe('Truth or Consequences, NM')
    expect(townOf('My location')).toBe('My location')
  })

  it('numbers', () => {
    expect(formatMiles(1109.4)).toBe('1,109 mi')
    expect(formatDuration(4500)).toBe('1 h 15 min')
    expect(formatDuration(1800)).toBe('30 min')
  })

  it('times in a given time zone', () => {
    expect(formatTime('2026-12-25T14:00:00Z', CHICAGO)).toBe('Fri, 8:00 AM CST')
    expect(formatTime('2026-12-25T14:00:00Z', 'America/Denver')).toBe('Fri, 7:00 AM MST')
    expect(formatSliderTime('2026-12-25T14:00:00Z', 48, CHICAGO)).toBe('Sun, Dec 27, 8:00 AM CST')
    expect(formatTyped('2026-12-26T08:00')).toBe('Sat, Dec 26, 8:00 AM')
  })

  it('time zone names', () => {
    expect(zoneName('America/New_York')).toBe('Eastern Time')
    expect(zoneName(CHICAGO, 'shortGeneric')).toBe('CT')
  })
})

describe('clock at the origin', () => {
  const now = new Date('2026-12-25T15:41:00Z')

  it('reads the clock in another time zone', () => {
    expect(clockAt(now, CHICAGO)).toBe('2026-12-25T09:41')
    expect(clockAt(new Date('2026-12-25T06:00:00Z'), CHICAGO)).toBe('2026-12-25T00:00') // midnight is not 24:00
  })

  it('suggests departures', () => {
    expect(nextFullHour(now, CHICAGO)).toBe('2026-12-25T10:00')
    expect(nextFullHour(new Date('2026-12-26T05:30:00Z'), CHICAGO)).toBe('2026-12-26T00:00') // 11:30 PM
    expect(departurePresets(now, CHICAGO).map((p) => p.value)).toEqual(['2026-12-25T09:41', '2026-12-25T11:41', '2026-12-26T06:00'])
  })
})

describe('days and times to pick', () => {
  it('counts days over months, years and clock changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2027-03-13', 2)).toBe('2027-03-15')
    expect(weekday('2026-12-27')).toBe(0)
  })

  it('offers half hours that are still to come, and keeps the current one', () => {
    expect(timesOn('2026-12-26', '2026-12-25T09:41')).toHaveLength(48)
    expect(timesOn('2026-12-25', '2026-12-25T22:41')).toEqual(['23:00', '23:30'])
    expect(timesOn('2026-12-25', '2026-12-25T22:41', '2026-12-25T22:41')).toEqual(['22:41', '23:00', '23:30'])
    expect(timesOn('2026-12-25', '2026-12-25T23:41')).toEqual([])
  })
})

describe('heatmap timeline', () => {
  const timeline = new HeatmapTimeline({
    hours: 4,
    cells: ['00123', '00000', '0--34'].map((risk) => ({ lat: 0, lon: 0, risk, cause: '-----' })),
  })

  it('looks up a cell at an hour', () => {
    expect(timeline.get(0, 3)).toBe(2)
    expect(timeline.get(2, 1)).toBe(UNKNOWN)
    expect(timeline.get(2, 4)).toBe(4)
  })

  it('lists only the cells that change', () => {
    expect(timeline.changedCells(0, 1)).toEqual([2])
    expect(timeline.changedCells(1, 2)).toEqual([0])
    expect(timeline.changedCells(2, 2)).toEqual([])
    expect(timeline.changedCells(4, 0)).toEqual([0, 2])
  })
})

describe('the colour of the slider', () => {
  it('is the worst square at each hour', () => {
    const cells = ['012-', '0-0-'].map((risk) => ({ lat: 0, lon: 0, risk, cause: '----' }))
    expect(worstByHour({ hours: 3, cells })).toEqual([0, 1, 2, UNKNOWN])
  })
})

describe('positions on the map', () => {
  it('finds points along a line', () => {
    const corner: [number, number][] = [
      [0, 0],
      [0, 1],
      [3, 1],
    ] // near the equator, so degrees are equally long
    expect(pointsAlong(corner, [0, 0.25, 0.5, 1])).toEqual([
      [0, 0],
      [0, 1],
      [1, 1],
      [3, 1],
    ])
  })

  it('puts a name tag where the route is on its own', () => {
    const straight = makeRoute('A')
    const detour = makeRoute('B', {
      line: [
        [-90, 40],
        [-91, 40.5],
        [-90, 41],
      ],
    })
    expect(tagPosition(detour, [straight, detour])).toEqual([-91, 40.5])
    expect(tagPosition(straight, [straight])).toEqual([-90, 40.5])
  })

  it('knows when the truck is at a mile', () => {
    const route = makeRoute('A') // 100 miles from 14:00 to 16:00
    expect([0, 25, 100].map((mile) => timeAt(route, mile).slice(11, 16))).toEqual(['14:00', '14:30', '16:00'])
  })

  it('moves the truck by the arrival times and leaves it at the destination', () => {
    // one hour for the first 25 miles, one hour for the other 75
    const route = makeRoute('A', {
      checkpoints: [
        makeCheckpoint(),
        makeCheckpoint({ mile: 25, eta_utc: '2027-01-10T15:00:00Z' }),
        makeCheckpoint({ mile: 100, eta_utc: '2027-01-10T16:00:00Z' }),
      ],
    })
    const latitudeAt = (hour: number) => truckPose(route, '2027-01-10T14:00:00Z', hour).position[1]
    expect([0, 1, 1.5, 2, 48].map(latitudeAt)).toEqual([40, 40.25, 40.625, 41, 41])
  })
})

describe('the truck on the map', () => {
  // 100 miles: north, then east. The second half has Severe weather.
  const route = makeRoute('A', {
    line: [
      [0, 0],
      [0, 1],
      [1, 1],
    ],
    checkpoints: [
      makeCheckpoint({ to_mile: 50 }),
      makeCheckpoint({ mile: 100, from_mile: 50, to_mile: 100, eta_utc: '2027-01-10T16:00:00Z', risk: 'severe' }),
    ],
  })
  const at = (hour: number) => truckPose(route, '2027-01-10T14:00:00Z', hour)

  it('points along the road, also at both ends', () => {
    expect([0, 0.5, 1.5, 2, 48].map((hour) => Math.round(at(hour).heading))).toEqual([0, 0, 90, 90, 90])
    expect(at(1).heading).toBeCloseTo(45, 0) // it turns in the corner instead of jumping
  })

  it('leaves the driven road behind it', () => {
    expect(at(0.5).driven).toEqual([
      [0, 0],
      [0, 0.5],
    ])
    expect(at(48).driven.at(-1)).toEqual([1, 1])
  })

  it('knows the weather it is in', () => {
    expect([0, 0.9, 1.1, 48].map((hour) => at(hour).risk)).toEqual(['low', 'low', 'severe', 'severe'])
  })
})

describe('validateTrip', () => {
  const place = (title: string, lat: number): Place => ({ title, lat, lon: -90, timezone: CHICAGO })
  const now = new Date('2026-12-25T15:00:00Z') // 9:00 AM in Chicago
  const good: TripFormValues = {
    origin: place('Chicago, IL', 41.88),
    destination: place('Dallas, TX', 32.78),
    departure: '2026-12-26T08:00',
    load: '42,000',
    emptyWeight: '33000',
    interval: 25,
  }
  const check = (changes: Partial<TripFormValues>) => validateTrip({ ...good, ...changes }, CHICAGO, now)

  it('accepts a good trip', () => {
    expect(check({})).toEqual({})
    expect(check({ load: '0', emptyWeight: '' })).toEqual({})
  })

  it('needs two different places', () => {
    expect(Object.keys(check({ origin: null, destination: null }))).toEqual(['origin', 'destination'])
    expect(check({ destination: place('Chicago again', 41.881) }).destination).toMatch(/same place/)
  })

  it('checks the departure on the clock of the origin', () => {
    expect(check({ departure: '' }).departure).toMatch(/Choose a departure/)
    expect(check({ departure: '2026-12-25T08:49' }).departure).toMatch(/already passed/)
    expect(check({ departure: '2026-12-25T08:50' }).departure).toBeUndefined() // ten minutes are fine
    expect(check({ departure: '2027-02-01T08:00' }).departure).toMatch(/does not reach that far/)
  })

  it('checks the weights', () => {
    expect(['42,000', '42000', ' 42 000 ', '42,000 lb', '0'].map(parseWeight)).toEqual([42000, 42000, 42000, 42000, 0])
    for (const text of ['', 'heavy', '42.000', '4,2', '1,2,3', '42 0', '1e5', '0x1F', 'Infinity', '٤٢']) {
      expect(parseWeight(text), text).toBeNaN()
    }
    expect(check({ load: '' }).load).toMatch(/Enter the load weight/)
    expect(check({ load: 'heavy' }).load).toMatch(/must be a whole number/)
    expect(check({ load: '-5' }).load).toMatch(/negative/)
    expect(check({ load: String(MAX_WEIGHT_LB + 1) }).load).toMatch(/200,000 lb or less/)
    expect(check({ emptyWeight: 'x' }).emptyWeight).toMatch(/empty truck weight/)
  })
})

describe('what the driver is told about a plan', () => {
  it('names the worst weather first, and a short stretch is never 0 miles', () => {
    const miles = { low: 57.4, moderate: 0, high: 0.2, severe: 42.4, no_travel: 0 }
    expect(riskVerdict(makeRoute('A', { miles_by_risk: miles }))).toBe('Weather risk: Severe for 42 mi, High for 1 mi. The rest is Low.')
    expect(riskVerdict(makeRoute('A'))).toBe('Low weather risk the whole way.')
  })

  it('has notes for long drives, distant forecasts, gusts and missing parts', () => {
    const notesFor = (route: Parameters<typeof makeRoute>[1]) => planNotes(makePlan({ routes: [makeRoute('B', route)] }))
    expect(planNotes(makePlan())).toEqual([])
    expect(notesFor({ duration_seconds: 12 * 3600 })[0].text).toMatch(/more than 11 hours/)
    expect(notesFor({ arrival_utc: '2027-01-14T14:00:00Z' })[0].text).toMatch(/day before you leave/)
    expect(notesFor({ checkpoints: [makeCheckpoint({ mile: 75, gust_mph: 51.6 })] })[0].title).toMatch(/^Gusts to 52 mph near mile 75$/)
    expect(notesFor({ checkpoints: [makeCheckpoint({ gust_mph: 51.6 })] })[0].urgent).toBe(true)
    expect(notesFor({ arrival_utc: '2027-01-14T14:00:00Z' })[0].urgent).toBe(false)
    expect(planNotes(makePlan({ heatmap: null, routes_note: 'Only one route.' })).map(({ text }) => text)).toEqual([
      'Only one route.',
      'The routes and their ratings are complete.',
    ])
  })
})

describe('the weight warning', () => {
  it('starts above 80,000 lb, not at it', () => {
    expect(overweightNote(48_000, 32_000)).toBeNull()
    expect(overweightNote(48_001, 32_000)).toBe(
      'Truck and cargo together weigh 80,001 lb. That is over the normal US limit of 80,000 lb, so this trip may need a permit.',
    )
  })

  it('works without an empty weight, and waits for real numbers', () => {
    expect(overweightNote(80_000, null)).toBeNull()
    expect(overweightNote(90_000, null)).toMatch(/^The cargo alone weighs 90,000 lb/)
    expect(overweightNote(NaN, 32_000)).toBeNull()
  })
})

describe('the saved truck', () => {
  it('comes back, without the load', () => {
    saveTruck({ emptyWeight: '32,000', interval: 10, load: '42,000' } as TripFormValues)
    expect(loadTruck()).toEqual({ emptyWeight: '32,000', interval: 10 })
  })

  it('ignores storage that holds something else', () => {
    for (const junk of ['not json', 'null', '{"interval": 7, "emptyWeight": 5}']) {
      localStorage.setItem('truck', junk)
      expect(loadTruck()).toEqual({ emptyWeight: '32,000', interval: 25 })
    }
  })
})

it('never says that gusts are weaker than the wind', () => {
  expect(formatWind(12, 21.5)).toBe('Wind 12 mph, gusts to 21.5')
  expect(formatWind(2, 1.8)).toBe('Wind 2 mph, no stronger gusts')
})

it('keeps the times under the slider short', () => {
  expect(formatTick('2027-01-10T14:00:00Z', 12, 'America/Chicago')).toBe('Sun 8 PM')
  expect(formatTick('2027-01-10T14:30:00Z', 24, 'America/Chicago')).toBe('Mon 8:30 AM')
})

it('gives the recommended route the same colour in every plan', () => {
  const first = { routes: ['A', 'B', 'C'].map((id) => makeRoute(id)) }
  const second = { routes: ['C', 'A', 'B'].map((id) => makeRoute(id)) }
  expect(routeColor(first, 'A')).toBe(routeColor(second, 'C'))
  expect(new Set(['A', 'B', 'C'].map((id) => routeColor(first, id))).size).toBe(3)
  expect(routeColor(first, 'A')).toBe('light-dark(#23407c, #c2d0ff)')
})

it('says which routes leave the US', () => {
  const routes = [makeRoute('A', { abroad: ['Canada'] }), makeRoute('B'), makeRoute('C', { abroad: ['Canada'] })]
  expect(planNotes(makePlan({ routes }))[0].title).toBe('Route A and Route C go through Canada')
  // urgent only for the route that is chosen
  expect(planNotes(makePlan({ routes }), undefined, routes[0])[0].urgent).toBe(true)
  expect(planNotes(makePlan({ routes }), undefined, routes[1])[0].urgent).toBe(false)
  expect(planNotes(makePlan({ routes: [makeRoute('B')] }))).toEqual([])
})
