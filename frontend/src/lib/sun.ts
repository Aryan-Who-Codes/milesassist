const RAD = Math.PI / 180
const DAY_MS = 86_400_000
const J2000 = Date.UTC(2000, 0, 1, 12)

/** How high the sun stands over this place, in degrees. Below 0 it has set. Good to a fraction of a degree, which is plenty here. */
export function sunHeight(when: number, lat: number, lon: number): number {
  const days = (when - J2000) / DAY_MS
  const anomaly = (357.529 + 0.98560028 * days) * RAD
  const longitude = (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * RAD
  const tilt = 23.439 * RAD
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude))
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(longitude), Math.cos(longitude))
  const hourAngle = (280.4606 + 360.9856473 * days + lon) * RAD - ascension
  return Math.asin(Math.sin(lat * RAD) * Math.sin(declination) + Math.cos(lat * RAD) * Math.cos(declination) * Math.cos(hourAngle)) / RAD
}

/** Twilight ends when the sun is 6 degrees below the horizon. After that a driver only sees what the lights reach. */
export function lightAt(when: number, lat: number, lon: number): 'daylight' | 'twilight' | 'dark' {
  const height = sunHeight(when, lat, lon)
  return height > -0.8 ? 'daylight' : height > -6 ? 'twilight' : 'dark'
}
