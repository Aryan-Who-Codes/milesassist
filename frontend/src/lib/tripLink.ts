import type { Place } from '../api/types'
import { INTERVALS } from './savedTruck'
import { parseWeight, type TripFormValues } from './validate'

export const MY_LOCATION = 'My location'
const PLACE = /^(.{1,120})@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)@([\w/+-]{1,64})$/
const DEPARTURE = /^20\d\d-\d\d-\d\dT\d\d:\d\d$/

/**
 * The trip as the part of the address after "#", so it survives a reload and can be shared. Browsers don't send that part to a
 * server, so no trip ends up in a log. Null when the trip starts or ends at the driver's own position: that is nobody else's business.
 */
export function tripHash({ origin, destination, departure, load, emptyWeight, interval }: TripFormValues): string | null {
  if (!origin || !destination || [origin.title, destination.title].includes(MY_LOCATION)) return null
  const place = ({ title, lat, lon, timezone }: Place) => `${title}@${lat},${lon}@${timezone}`
  const params = new URLSearchParams({
    from: place(origin),
    to: place(destination),
    at: departure,
    load: String(parseWeight(load)),
    empty: emptyWeight.trim() && String(parseWeight(emptyWeight)),
    every: String(interval),
  })
  return `#${params.toString().replace(/%(2C|2F|3A|40)/g, (code) => decodeURIComponent(code))}`
}

function readPlace(text: string | null): Place | null {
  const [, title, lat, lon, timezone] = PLACE.exec(text?.replace(/\p{C}/gu, '') ?? '') ?? []
  if (!title?.trim() || Math.abs(Number(lat)) > 90 || Math.abs(Number(lon)) > 180) return null
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone })
  } catch {
    return null // not a time zone
  }
  return { title: title.trim(), lat: Number(lat), lon: Number(lon), timezone }
}

/** Anybody can write a link, so everything in it is checked. Null when any part is missing or wrong. */
export function readTripHash(hash: string): TripFormValues | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const origin = readPlace(params.get('from'))
  const destination = readPlace(params.get('to'))
  const departure = params.get('at') ?? ''
  const interval = INTERVALS.find((miles) => String(miles) === params.get('every'))
  const load = parseWeight(params.get('load') ?? '')
  const empty = params.get('empty') ?? ''
  if (!origin || !destination || !interval || Number.isNaN(load) || (empty && Number.isNaN(parseWeight(empty)))) return null
  if (!DEPARTURE.test(departure) || Number.isNaN(Date.parse(`${departure}Z`))) return null
  const pounds = (weight: number) => weight.toLocaleString('en-US')
  return { origin, destination, departure, interval, load: pounds(load), emptyWeight: empty && pounds(parseWeight(empty)) }
}
