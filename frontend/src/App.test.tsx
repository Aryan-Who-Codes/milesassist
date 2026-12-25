import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { RefObject } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, pingServer, planTrip } from './api/client'
import type { Plan } from './api/types'
import App from './App'
import { EXAMPLE_TRIP } from './lib/presets'
import { readTripHash, tripHash } from './lib/tripLink'
import { makePlan } from './test/plan'

const { map } = vi.hoisted(() => ({
  map: { setHour: vi.fn(), focusCheckpoint: vi.fn(), startRide: vi.fn(), stopRide: vi.fn(), showCountry: vi.fn(), broken: false },
}))

vi.mock('./api/client', async (original) => ({ ...(await original<object>()), planTrip: vi.fn(), pingServer: vi.fn() }))
vi.mock('./api/alerts', () => ({ fetchRoadAlerts: vi.fn().mockResolvedValue([]) }))
vi.mock('./components/TripMap', () => ({
  // jsdom has no WebGL, so the map itself is tested in a real browser
  default: ({ controllerRef }: { controllerRef: RefObject<unknown> }) => {
    if (map.broken) throw new Error('WebGL2 is required')
    controllerRef.current = map
    return null
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
  map.broken = false
  localStorage.clear()
  history.replaceState(null, '', '/')
  window.scrollTo = vi.fn() // jsdom has no layout
  window.matchMedia = vi.fn().mockReturnValue({ matches: false })
  vi.mocked(pingServer).mockResolvedValue({ status: 'ok' })
})

async function planExampleTrip() {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: 'Use an example trip' }))
  await user.click(screen.getByRole('button', { name: 'See routes' }))
  return user
}

const isFormOpen = () => screen.queryByRole('button', { name: 'See routes' }) !== null

describe('planning a trip', () => {
  it('shows progress, then the answer', async () => {
    let answer!: (plan: Plan) => void
    vi.mocked(planTrip).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await planExampleTrip()
    expect(screen.getByText(/Finding truck routes/)).toBeTruthy()
    expect(isFormOpen()).toBe(false)

    answer(makePlan())
    expect(await screen.findByRole('heading', { name: 'Take Route B' })).toBeTruthy()
    expect(within(screen.getByLabelText('Recommendation')).getByText('Low weather risk the whole way.')).toBeTruthy()
    expect(screen.getByText(/Route B has fewer Severe miles/)).toBeTruthy()
    const [first, second] = within(screen.getByLabelText('Route options')).getAllByRole('button')
    expect(first.textContent).toMatch(/Route B.*Recommended.*30 min slower/)
    expect(second.textContent).toMatch(/Route A.*Fastest.*Low 50 mi.*Severe 50 mi.*Avg risk 1.50 of 4/)
  })

  it('repeats the weight warning next to the answer', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    const user = await planExampleTrip()
    await screen.findByRole('heading', { name: 'Take Route B' })
    expect(screen.queryByText(/may need a permit/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: /^Truck/ }))
    await user.click(screen.getByRole('button', { name: 'Near max 48,000' }))
    await user.click(screen.getByRole('button', { name: 'Reefer 35,000' }))
    await user.click(screen.getByRole('button', { name: 'See routes' }))
    await screen.findByRole('heading', { name: 'Take Route B' })
    expect(screen.getAllByText(/together weigh 83,000 lb/).length).toBe(2) // in the folded form and with the answer
  })

  it('can be cancelled without losing the form', async () => {
    vi.mocked(planTrip).mockReturnValue(new Promise(() => {}))
    const user = await planExampleTrip()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(vi.mocked(planTrip).mock.calls[0][1]?.aborted).toBe(true)
    expect(isFormOpen()).toBe(true)
    expect(screen.getByLabelText<HTMLInputElement>('Origin').value).toBe('Denver, CO')
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('reports a problem and can try again', async () => {
    vi.mocked(planTrip).mockRejectedValueOnce(new ApiError('upstream_timeout', 'The weather service took too long.'))
    const user = await planExampleTrip()
    expect((await screen.findByRole('alert')).textContent).toMatch(/A service took too long.*The weather service took too long/)
    expect(isFormOpen()).toBe(true)

    vi.mocked(planTrip).mockResolvedValueOnce(makePlan())
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Take Route B' })).toBeTruthy()
    const [first, second] = vi.mocked(planTrip).mock.calls
    expect(second[0]).toEqual(first[0])
  })

  it('says so when no route is safe', async () => {
    const plan = makePlan()
    plan.recommendation.do_not_travel = true
    vi.mocked(planTrip).mockResolvedValue(plan)
    await planExampleTrip()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/Do not travel at this time.*Route B is the least bad option, not a safe one/)
    expect(screen.getByText('Least bad')).toBeTruthy()
    expect(screen.queryByText('Recommended')).toBeNull()
  })

  it('moves the map with the slider', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    await planExampleTrip()
    const slider = await screen.findByRole('slider', { name: 'Forecast map' })
    fireEvent.change(slider, { target: { value: '5' } })
    expect(map.setHour).toHaveBeenLastCalledWith(5)
    const panel = screen.getByLabelText('Forecast map', { selector: 'section' })
    expect(panel.textContent).toMatch(/Your truck:has arrived.*Worst nearby:L ?Low/)
    fireEvent.change(slider, { target: { value: '1' } })
    expect(panel.textContent).toMatch(/On your road:L ?Low.*Worst nearby:S ?Severe/) // a storm next to the road
    fireEvent.change(slider, { target: { value: '5' } })
    expect(slider.getAttribute('aria-valuetext')).toBe('Sun, Jan 10, 1:00 PM CST, 5 hours after departure')
  })

  it('plays the trip and can be paused', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    const user = await planExampleTrip()
    await user.click(await screen.findByRole('button', { name: 'Play the forecast' }))
    expect(map.setHour).toHaveBeenLastCalledWith(1, expect.any(Number))
    await user.click(screen.getByRole('button', { name: 'Pause the forecast' }))
    expect(screen.getByRole('button', { name: 'Play the forecast' })).toBeTruthy()
  })

  it('shows which step of the ranking decided', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    await planExampleTrip()
    const step = await screen.findByText('put B before A')
    expect(step.closest('tr')?.textContent).toBe('Severe milesput B before A050')
  })

  it('rides along with the truck, and the map can end it', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    const user = await planExampleTrip()
    await user.click(await screen.findByRole('button', { name: 'Ride along' }))
    expect(map.setHour).toHaveBeenLastCalledWith(1, expect.any(Number))
    expect(screen.getByRole('button', { name: 'Pause the forecast' })).toBeTruthy()
    act(() => map.startRide.mock.lastCall![0]()) // the driver moved the map
    expect(screen.getByRole('button', { name: 'Ride along' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Ride along' }))
    await user.click(screen.getByRole('button', { name: 'End ride' }))
    expect(map.stopRide).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Play the forecast' })).toBeTruthy()
  })

  it('explains a checkpoint', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    const user = await planExampleTrip()
    await user.click(await screen.findByRole('button', { name: /^Route A/ }))
    await user.click(screen.getByRole('button', { name: 'Show all 2 checkpoints' }))
    await user.click(screen.getByRole('button', { name: 'Mile 100 details' }))
    expect(screen.getByText('Why Severe:').parentElement?.textContent).toBe('Why Severe: Rain 0.6 in/hr is Severe.')
    expect(map.focusCheckpoint).toHaveBeenLastCalledWith('A', 1)
    await user.click(screen.getByRole('button', { name: 'Mile 100 details' }))
    expect(screen.queryByText('Why Severe:')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Hide the checkpoints' }))
    expect(screen.queryByRole('button', { name: 'Mile 100 details' })).toBeNull()
  })

  it('draws the wind along the selected route', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    await planExampleTrip()
    const strip = await screen.findByLabelText('Weather along Route B')
    expect(within(strip).getByRole('img', { name: 'The strongest wind is 8 mph near mile 0.' })).toBeTruthy()
    expect(within(strip).getByText(/No rain or snow at any checkpoint/)).toBeTruthy()
    expect(within(strip).queryByText(/not wind/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^A?\s?Route A/ }))
    const rainy = await screen.findByLabelText('Weather along Route A')
    expect(within(rainy).getByText(/that are not green are risky because of rain, not wind/)).toBeTruthy()
  })

  it('works without a map', async () => {
    map.broken = true
    vi.spyOn(console, 'error').mockImplementation(() => {}) // React logs the error of the map
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    const user = await planExampleTrip()
    expect(await screen.findByRole('heading', { name: 'Take Route B' })).toBeTruthy()
    expect(screen.getByText('The map could not start')).toBeTruthy()
    expect(screen.queryByRole('slider', { name: 'Forecast map' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show all 2 checkpoints' }))
    await user.click(screen.getByRole('button', { name: 'Mile 100 details' }))
    expect(screen.getByText('Why Low:')).toBeTruthy()
  })

  it('can go back to the plan without changing the trip', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    const user = await planExampleTrip()
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(isFormOpen()).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(isFormOpen()).toBe(false)
    expect(planTrip).toHaveBeenCalledOnce()
  })

  it('gives the arrival on both clocks when the time zone changes', async () => {
    const plan = makePlan()
    vi.mocked(planTrip).mockResolvedValue({ ...plan, destination: { ...plan.destination, timezone: 'America/New_York' } })
    await planExampleTrip()
    const [first] = within(await screen.findByLabelText('Route options')).getAllByRole('button')
    expect(first.textContent).toMatch(/Arrives 11:00 AM EST, Sun/)
    expect(first.textContent).toMatch(/Sun, 10:00 AM CST on the origin's clock/)
  })

  it('gives it once when the two time zones have the same clock', async () => {
    const plan = makePlan()
    vi.mocked(planTrip).mockResolvedValue({ ...plan, destination: { ...plan.destination, timezone: 'America/Menominee' } })
    await planExampleTrip()
    const [first] = within(await screen.findByLabelText('Route options')).getAllByRole('button')
    expect(first.textContent).toMatch(/Arrives 10:00 AM CST, Sun/)
    expect(first.textContent).not.toMatch(/origin's clock/)
  })

  it('asks for another trip when there is no route, which is not an error', async () => {
    vi.mocked(planTrip).mockRejectedValue(new ApiError('no_route', 'There is no truck route between these two places.'))
    await planExampleTrip()
    expect((await screen.findByText('No truck route found')).closest('[role]')?.getAttribute('role')).toBe('status')
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    expect(isFormOpen()).toBe(true)
  })

  it('says when the device is offline, and keeps the plan', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    await planExampleTrip()
    await screen.findByRole('heading', { name: 'Take Route B' })
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    fireEvent(window, new Event('offline'))
    expect(screen.getByText(/This plan stays here/)).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Take Route B' })).toBeTruthy()
    onLine.mockReturnValue(true)
    fireEvent(window, new Event('online'))
    expect(screen.queryByText('You are offline')).toBeNull()
    expect(screen.getByText('You are back online')).toBeTruthy()
    onLine.mockRestore()
  })

  it('offers a calmer departure and plans it', async () => {
    const plan = makePlan()
    const stormy = { ...plan.routes[1], recommended: true, checkpoints: [plan.routes[1].checkpoints[0]] }
    const cells = [{ lat: 40, lon: -90, risk: '3300'.padEnd(49, '0'), cause: '-'.repeat(49) }]
    vi.mocked(planTrip).mockResolvedValue({ ...plan, routes: [stormy], heatmap: { cell_degrees: 0.1, hours: 48, cells } })
    const user = await planExampleTrip()
    const tip = await screen.findByLabelText('A better time to leave')
    expect(tip.textContent).toMatch(/Leave Sun, Jan 10, 10:00 AM, 2 h later, and Route A looks Low the whole way/)
    await user.click(within(tip).getByRole('button', { name: 'Plan for that time' }))
    expect(vi.mocked(planTrip).mock.lastCall?.[0].departure).toBe('2027-01-10T10:00')
    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    expect(screen.getByRole('button', { name: /^Departure, / }).textContent).toBe('Sun, Jan 10, 10:00 AM')
  })
})

it('swaps the origin and the destination', async () => {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: 'Use an example trip' }))
  await user.click(screen.getByRole('button', { name: 'Swap origin and destination' }))
  expect(screen.getByLabelText<HTMLInputElement>('Origin').value).toBe('Salt Lake City, UT')
  expect(screen.getByLabelText<HTMLInputElement>('Destination').value).toBe('Denver, CO')
})

describe('the browser history', () => {
  const showApp = () =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <App />
      </QueryClientProvider>,
    )
  const link = (departure: string) => tripHash({ ...EXAMPLE_TRIP, departure, interval: 50 })!
  const NEXT_WEEK = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)

  it('goes back to the form and forward to the plan, without a new request', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    await planExampleTrip()
    await screen.findByRole('heading', { name: 'Take Route B' })
    expect(readTripHash(location.hash)?.destination?.title).toBe('Salt Lake City, UT')
    expect(document.title).toBe('Denver, CO to Salt Lake City, UT | MilesAssist')

    history.back()
    expect(await screen.findByRole('button', { name: 'See routes' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Take Route B' })).toBeNull()
    expect(screen.getByLabelText<HTMLInputElement>('Origin').value).toBe('Denver, CO')
    expect(location.hash).toBe('')

    history.forward()
    expect(await screen.findByRole('heading', { name: 'Take Route B' })).toBeTruthy()
    expect(isFormOpen()).toBe(false)
    expect(planTrip).toHaveBeenCalledOnce()
  })

  it('starts a new trip with an empty form, and Back returns to the plan', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    const user = await planExampleTrip()
    await screen.findByRole('heading', { name: 'Take Route B' })
    await user.click(screen.getByRole('button', { name: 'New trip' }))
    expect(screen.queryByRole('heading', { name: 'Take Route B' })).toBeNull()
    expect(screen.getByLabelText<HTMLInputElement>('Origin').value).toBe('')
    expect(screen.getByLabelText<HTMLInputElement>('Destination').value).toBe('')
    expect(location.hash).toBe('')
    expect(map.showCountry).toHaveBeenCalledOnce()

    history.back()
    expect(await screen.findByRole('heading', { name: 'Take Route B' })).toBeTruthy()
    expect(planTrip).toHaveBeenCalledOnce()
  })

  it('plans the trip of a link', async () => {
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    history.replaceState(null, '', link(`${NEXT_WEEK}T08:00`))
    showApp()
    expect(await screen.findByRole('heading', { name: 'Take Route B' })).toBeTruthy()
    expect(planTrip).toHaveBeenCalledOnce()
    expect(vi.mocked(planTrip).mock.lastCall?.[0]).toMatchObject({ departure: `${NEXT_WEEK}T08:00`, load_lb: 42_000, interval_miles: 50 })
  })

  it('only fills in the form when the departure of a link has passed', async () => {
    history.replaceState(null, '', link('2026-01-05T08:00'))
    showApp()
    expect(await screen.findByText('That time has already passed at the origin.')).toBeTruthy()
    expect(screen.getByLabelText<HTMLInputElement>('Destination').value).toBe('Salt Lake City, UT')
    expect(planTrip).not.toHaveBeenCalled()
  })

  it('does not come back to a search that was cancelled', async () => {
    vi.mocked(planTrip).mockReturnValueOnce(new Promise(() => {}))
    const user = await planExampleTrip()
    const before = history.length
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(location.hash).toBe('')
    vi.mocked(planTrip).mockResolvedValue(makePlan())
    await user.click(screen.getByRole('button', { name: 'See routes' }))
    await screen.findByRole('heading', { name: 'Take Route B' })
    expect(history.length).toBe(before)
  })
})
