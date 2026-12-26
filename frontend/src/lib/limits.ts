/** Where each level starts, from Moderate to No Travel. The same numbers as backend/trips/services/risk.py, and a test there compares them. */
export const WIND_MPH = [25, 35, 45, 55]
export const RAIN_IN_HR = [0.1, 0.25, 0.5, 1]
export const SNOW_IN_HR = [0.5, 1, 2, 3]
/** Over this load, wind from 45 mph is No Travel. */
export const NO_TRAVEL_LOAD_LB = 30_000
/** Over this load, wind from 35 mph is Severe. */
export const SEVERE_LOAD_LB = 40_000

/** The wind that starts each level for one load, null for a level that this load skips. */
export function windLimits(loadLb: number): (number | null)[] {
  const [moderate, high, severe, noTravel] = WIND_MPH
  if (loadLb > SEVERE_LOAD_LB) return [moderate, null, high, severe]
  if (loadLb > NO_TRAVEL_LOAD_LB) return [moderate, high, null, severe]
  return [moderate, high, severe, noTravel]
}
