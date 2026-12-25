import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { loadMapMode, applyMapMode } from '../lib/mapMode'
import { MapModes } from './MapModes'

beforeEach(() => localStorage.clear())

it('changes the map style and closes', async () => {
  const user = userEvent.setup()
  const onPick = vi.fn()
  render(<MapModes mode="map" onPick={onPick} />)
  await user.click(screen.getByRole('button', { name: 'Map style: Map' }))
  expect(screen.getByRole('button', { name: 'Map' }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByRole('button', { name: 'Satellite' }))
  expect(onPick).toHaveBeenCalledWith('satellite')
  expect(screen.queryByRole('group')).toBeNull()

  await user.click(screen.getByRole('button', { name: 'Map style: Map' }))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('group')).toBeNull()
})

it('remembers the map style', () => {
  applyMapMode('dark')
  expect(loadMapMode()).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark') // the whole page
  applyMapMode('satellite')
  expect(document.documentElement.dataset.theme).toBeUndefined()
  localStorage.setItem('map-mode', 'something old')
  expect(loadMapMode()).toBe('map')
})
