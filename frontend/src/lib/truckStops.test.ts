import { expect, it } from 'vitest'
import { makeRoute } from '../test/plan'
import { searchPoint, stopsBefore } from './truckStops'

const route = makeRoute('A') // 100 miles due north, from 40 to 41 degrees
const stop = (name: string, lat: number, lon = -90) => ({ name, town: 'Galesburg, IL', lat, lon })

it('looks around the middle of the stretch before the break', () => {
  expect(searchPoint(route, 85).lat).toBeCloseTo(40.625)
  expect(searchPoint(route, 20).lat).toBeCloseTo(40.1) // the trip starts inside that stretch
})

it('keeps the last three beside the road, in driving order', () => {
  const stops = [stop('after the break', 40.9), stop('too early', 40.3), stop('far off', 40.7, -89.9)]
  const good = [stop('D', 40.8), stop('A', 40.5), stop('C', 40.75, -89.98), stop('B', 40.6)]
  const found = stopsBefore(route, 85, [...stops, ...good])
  expect(found.map(({ name }) => name)).toEqual(['B', 'C', 'D'])
  expect(found.map(({ mile }) => Math.round(mile))).toEqual([60, 75, 80])
})
