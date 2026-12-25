import type { Feature } from 'geojson'

const M_PER_DEGREE = 111_195
const GREEN = '#00674f'
const INK = '#17212b'

// A truck made of boxes. One unit is its width; x goes to the right, y ahead, and base and top are heights.
type Box = { x: number; from: number; to: number; base: number; top: number; color: string }
const BOXES: Box[] = [
  { x: 0.46, from: -1.95, to: 1.72, base: 0.05, top: 0.3, color: INK }, // chassis and wheels
  { x: 0.5, from: -2, to: 0.75, base: 0.3, top: 1.5, color: '#ffffff' },
  { x: 0.51, from: -2.01, to: 0.76, base: 0.68, top: 0.9, color: GREEN }, // the stripe on the trailer
  { x: 0.46, from: 0.9, to: 1.75, base: 0.3, top: 1.15, color: GREEN },
  { x: 0.4, from: 0.9, to: 1.35, base: 1.15, top: 1.42, color: GREEN }, // wind deflector
  { x: 0.4, from: 1.7, to: 1.78, base: 0.72, top: 1.06, color: '#cbe9f6' }, // windshield
]

/** The truck standing on the map, `width` metres wide, in a ring in the colour of the weather it is in. */
export function truckModel([lon, lat]: [number, number], heading: number, width: number, risk: string): Feature[] {
  const angle = (heading * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const north = width / M_PER_DEGREE
  const east = north / Math.cos((lat * Math.PI) / 180)
  const place = ([x, y]: number[]) => [lon + (x * cos + y * sin) * east, lat + (y * cos - x * sin) * north]
  const solid = (outlines: number[][][], base: number, top: number, color: string): Feature => ({
    type: 'Feature',
    properties: { color, base: base * width, top: top * width },
    geometry: { type: 'Polygon', coordinates: outlines.map((points) => [...points, points[0]].map(place)) },
  })
  const circle = (radius: number) =>
    Array.from({ length: 40 }, (_, i) => [radius * Math.cos((i * Math.PI) / 20), radius * Math.sin((i * Math.PI) / 20)])
  return [
    solid([circle(2.55), circle(2.1).reverse()], 0, 0.08, risk),
    ...BOXES.map(({ x, from, to, base, top, color }) =>
      solid(
        [
          [
            [-x, from],
            [x, from],
            [x, to],
            [-x, to],
          ],
        ],
        base,
        top,
        color,
      ),
    ),
  ]
}
