import type { Polygon } from 'geojson'
import { expect, it } from 'vitest'
import { truckModel } from './truckModel'

const HERE: [number, number] = [-100, 40]
const windshield = (heading: number) => {
  const ring = (truckModel(HERE, heading, 1000, '#fff').at(-1)!.geometry as Polygon).coordinates[0].slice(0, 4)
  return [0, 1].map((axis) => ring.reduce((sum, point) => sum + point[axis], 0) / 4 - HERE[axis])
}

it('looks where it drives', () => {
  const [lonNorth, latNorth] = windshield(0)
  expect(lonNorth).toBeCloseTo(0, 6)
  expect(latNorth * 111_195).toBeCloseTo(1740, 0) // 1.74 widths ahead of its middle
  const [lonEast, latEast] = windshield(90)
  expect(latEast).toBeCloseTo(0, 6)
  expect(lonEast * 111_195 * Math.cos((40 * Math.PI) / 180)).toBeCloseTo(1740, 0)
})

it('stands on the colour of the weather', () => {
  expect(truckModel(HERE, 0, 1000, '#c62a32')[0].properties).toMatchObject({ color: '#c62a32', base: 0 })
})
