import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, searchPlaces } from '../api/client'
import type { Place } from '../api/types'
import { toPlanRequest, type TripFormValues } from '../lib/validate'
import { TripForm } from './TripForm'

vi.mock('../api/client', async (original) => ({ ...(await original<object>()), searchPlaces: vi.fn() }))

const PLACES: Record<string, Place> = {
  chicago: { title: 'Chicago, IL', lat: 41.88, lon: -87.63, timezone: 'America/Chicago' },
  dallas: { title: 'Dallas, TX', lat: 32.78, lon: -96.8, timezone: 'America/Chicago' },
  reno: { title: 'Reno, NV', lat: 39.53, lon: -119.81, timezone: 'America/Los_Angeles' },
}

const onSubmit = vi.fn()

function renderForm(serverError: ApiError | null = null, values: TripFormValues | null = null) {
  const form = (error: ApiError | null) => (
    <QueryClientProvider client={new QueryClient()}>
      <TripForm serverError={error} values={values} onSubmit={onSubmit} />
    </QueryClientProvider>
  )
  const { rerender } = render(form(serverError))
  return { user: userEvent.setup(), showServerError: (error: ApiError) => rerender(form(error)) }
}

const field = (name: RegExp) => screen.getByLabelText<HTMLInputElement>(name, { selector: 'input' })
const submit = () => screen.getByRole('button', { name: 'See routes' })
const openTruck = () => screen.getByRole('button', { name: /^Truck/ })
const departure = () => screen.getByRole('button', { name: /^Departure, / })

beforeEach(() => {
  localStorage.clear()
  onSubmit.mockReset()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T15:41:00Z') }) // 9:41 AM in Chicago
  vi.mocked(searchPlaces).mockImplementation(async (text) =>
    Object.entries(PLACES).flatMap(([key, place]) => (text.toLowerCase().startsWith(key) ? [place] : [])),
  )
})

afterEach(() => void vi.useRealTimers())

describe('trip form', () => {
  it('sends the trip that was typed in', async () => {
    const { user } = renderForm()
    await user.type(field(/^Origin$/), 'Chicago')
    await user.click(await screen.findByRole('option', { name: 'Chicago, IL' }))
    await user.type(field(/^Destination$/), 'Dallas')
    await user.click(await screen.findByRole('option', { name: 'Dallas, TX' }))
    await user.click(openTruck())
    expect(field(/^Load weight/).value).toBe('42,000') // typical values, ready to change
    expect(field(/^Empty truck weight/).value).toBe('32,000')
    await user.click(screen.getByRole('button', { name: 'Light 25,000' }))
    await user.click(screen.getByRole('button', { name: 'Reefer 35,000' }))
    await user.click(screen.getByRole('radio', { name: /50 miles/ }))
    await user.click(submit())
    expect(onSubmit).toHaveBeenCalledOnce()
    expect(toPlanRequest(onSubmit.mock.lastCall![0])).toEqual({
      origin: { label: 'Chicago, IL', lat: 41.88, lon: -87.63 },
      destination: { label: 'Dallas, TX', lat: 32.78, lon: -96.8 },
      departure: '2026-12-25T10:00',
      load_lb: 25000,
      empty_weight_lb: 35000,
      interval_miles: 50,
    })
  })

  it('shows what is missing and goes to the first problem', async () => {
    const { user } = renderForm()
    const alerts = () => screen.queryAllByRole('alert').map((alert) => alert.textContent)
    await user.click(openTruck())
    await user.clear(field(/^Load weight/))
    expect(alerts()).toEqual([]) // not sent yet, so no complaint
    await user.click(openTruck())
    await user.click(submit())
    expect(alerts()).toEqual([
      'Pick the origin from the suggestions.',
      'Pick the destination from the suggestions.',
      'Enter the load weight, or 0 without cargo.', // the truck opens again to show it
    ])
    expect(document.activeElement).toBe(field(/^Origin$/))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('never picks a suggestion that belongs to older text', async () => {
    const { user } = renderForm()
    await user.type(field(/^Origin$/), 'Chicago')
    await screen.findByRole('option', { name: 'Chicago, IL' })
    await user.clear(field(/^Origin$/))
    await user.type(field(/^Origin$/), 'Dallas{Enter}') // before the new search has answered
    expect(field(/^Origin$/).value).toBe('Dallas')
    expect(onSubmit).not.toHaveBeenCalled()
    await screen.findByRole('option', { name: 'Dallas, TX' })
    await user.keyboard('{Enter}')
    expect(field(/^Origin$/).value).toBe('Dallas, TX')
  })

  it('says what to do when nothing matches', async () => {
    const { user } = renderForm()
    await user.type(field(/^Origin$/), 'Xyzzy')
    expect(await screen.findByText(/No US places match “Xyzzy”/)).toBeTruthy()
  })

  it('shows a problem with the search', async () => {
    vi.mocked(searchPlaces).mockRejectedValue(new ApiError('rate_limited', 'Try again in 20 seconds.'))
    const { user } = renderForm()
    await user.type(field(/^Origin$/), 'Chicago')
    expect((await screen.findByRole('alert')).textContent).toBe('Try again in 20 seconds.')
  })

  it("keeps the departure on the origin's clock", async () => {
    const { user } = renderForm()
    await user.type(field(/^Origin$/), 'Reno')
    await user.click(await screen.findByRole('option', { name: 'Reno, NV' }))
    expect(departure().textContent).toBe('Fri, Dec 25, 8:00 AM') // 7:41 AM there
    expect(screen.getByText("Pacific Time. It's 7:41 AM there now.")).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Tomorrow 6 AM' }))
    expect(departure().textContent).toBe('Sat, Dec 26, 6:00 AM')
  })

  it('picks a day and a time that are still to come', async () => {
    const { user } = renderForm()
    await user.type(field(/^Origin$/), 'Chicago')
    await user.click(await screen.findByRole('option', { name: 'Chicago, IL' }))
    await user.click(departure())
    const day = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
    expect(day('Thursday, December 24').disabled).toBe(true)
    expect(screen.queryByRole('button', { name: '9:30 AM' })).toBeNull() // it's 9:41 AM
    expect(day('Previous month').disabled).toBe(true)
    expect(screen.getByText('You can pick today to Jan 7. The weather forecast ends there.')).toBeTruthy()
    await user.click(day('Next month'))
    expect(screen.getByText('January 2027')).toBeTruthy()
    expect(day('Next month').disabled).toBe(true)
    expect(day('Thursday, January 7').disabled).toBe(false)
    expect(day('Friday, January 8').disabled).toBe(true) // no forecast yet
    await user.click(day('Previous month'))
    day('Friday, December 25').focus()

    await user.keyboard('{ArrowRight}{Enter}')
    expect(departure().textContent).toBe('Sat, Dec 26, 10:00 AM')
    await user.click(screen.getByRole('button', { name: '9:30 AM' }))
    expect(departure().textContent).toBe('Sat, Dec 26, 9:30 AM')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(departure())

    await user.click(departure())
    await user.click(day('Friday, December 25')) // 9:30 AM has passed today
    expect(departure().textContent).toBe('Fri, Dec 25, 10:00 AM')
    day('Thursday, December 31').focus()
    await user.keyboard('{ArrowRight}') // turns the page
    expect(document.activeElement).toBe(day('Friday, January 1'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(departure())
    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(departure().textContent).toBe('Fri, Dec 25, 10:00 AM')
  })

  it('uses the location of the device', async () => {
    const getCurrentPosition = vi.fn((found: PositionCallback) =>
      found({ coords: { latitude: 41.5, longitude: -90.5 } } as GeolocationPosition),
    )
    vi.stubGlobal('navigator', Object.assign(navigator, { geolocation: { getCurrentPosition } }))
    const { user } = renderForm()
    await user.click(screen.getByRole('button', { name: 'Use my location' }))
    expect(field(/^Origin$/).value).toBe('My location')
  })

  it("shows the server's message next to its field until something changes", async () => {
    const { user, showServerError } = renderForm()
    await user.click(screen.getByRole('button', { name: 'Use an example trip' }))
    await user.click(submit())
    expect(onSubmit).toHaveBeenCalledOnce()
    showServerError(new ApiError('invalid_request', 'Not valid.', { load_lb: ['Too heavy for this road.'] }))
    expect(screen.getByRole('alert').textContent).toBe('Too heavy for this road.')
    await user.click(screen.getByRole('button', { name: 'Light 25,000' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  })

  it("goes to the field of the server's message, also for a trip from a link", () => {
    const trip: TripFormValues = {
      origin: PLACES.chicago,
      destination: PLACES.dallas,
      departure: '2026-12-26T08:00',
      load: '42,000',
      emptyWeight: '',
      interval: 25,
    }
    const { showServerError } = renderForm(null, trip)
    showServerError(new ApiError('invalid_request', 'Not valid.', { load_lb: ['Too heavy for this road.'] }))
    expect(screen.getByRole('alert').textContent).toBe('Too heavy for this road.')
    expect(document.activeElement).toBe(field(/^Load weight/))
  })

  it('warns about a truck that is too heavy, but still plans the trip', async () => {
    const { user } = renderForm()
    await user.click(screen.getByRole('button', { name: 'Use an example trip' }))
    expect(screen.queryByText(/may need a permit/)).toBeNull() // 74,000 lb
    await user.click(openTruck())
    await user.clear(field(/^Load weight/))
    await user.type(field(/^Load weight/), '90,000')
    expect(screen.getByText(/together weigh 122,000 lb.*may need a permit/)).toBeTruthy()
    await user.click(submit())
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it('does not take 42.000 for 42 pounds', async () => {
    const { user } = renderForm()
    await user.click(screen.getByRole('button', { name: 'Use an example trip' }))
    await user.click(openTruck())
    await user.clear(field(/^Load weight/))
    await user.type(field(/^Load weight/), '42.000')
    await user.click(submit())
    expect(screen.getByRole('alert').textContent).toBe('The load weight must be a whole number, like 42,000.')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('remembers the truck for the next visit, but not the load', async () => {
    const { user } = renderForm()
    await user.click(screen.getByRole('button', { name: 'Use an example trip' }))
    await user.click(openTruck())
    await user.click(screen.getByRole('button', { name: 'No cargo 0' }))
    await user.click(screen.getByRole('button', { name: 'Tractor only 18,000' }))
    await user.click(submit())
    document.body.innerHTML = ''
    renderForm()
    expect(field(/^Empty truck weight/).value).toBe('18,000')
    expect(field(/^Load weight/).value).toBe('42,000')
  })
})
