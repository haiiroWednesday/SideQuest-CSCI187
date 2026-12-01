// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DeviceWalkingDirections } from '../src/view/DeviceWalkingDirections'
import * as deviceLocation from '../src/controller/deviceLocation'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Device walking directions view', () => {
  it('shows a denial message when device location permission is denied', async () => {
    vi.spyOn(deviceLocation, 'requestDeviceLocation').mockResolvedValue({
      status: 'error',
      reason: 'denied',
    })

    render(<DeviceWalkingDirections location="Music Hall, SCU" />)

    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }))

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(
        'Location access was denied. You can still search the venue in Maps.'
      )
    })
  })

  it('does not request device location before the user clicks the button', () => {
    const requestLocation = vi.spyOn(deviceLocation, 'requestDeviceLocation')

    render(<DeviceWalkingDirections location="Music Hall, SCU" />)

    expect(requestLocation).not.toHaveBeenCalled()
  })

  it('shows walking directions with the retrieved coordinates and venue', async () => {
    vi.spyOn(deviceLocation, 'requestDeviceLocation').mockResolvedValue({
      status: 'ready',
      coordinates: { latitude: 37.3496, longitude: -121.9380 },
    })

    render(<DeviceWalkingDirections location="Music Hall, SCU" />)

    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }))

    const link = await screen.findByRole('link', {
      name: 'Open walking directions in Google Maps',
    })
    const href = link.getAttribute('href')
    if (href === null) throw new Error('Expected walking-directions link to have an href')

    const directionsUrl = new URL(href)
    expect(directionsUrl.hostname).toBe('www.google.com')
    expect(directionsUrl.searchParams.get('travelmode')).toBe('walking')
    expect(directionsUrl.searchParams.get('destination')).toBe('Music Hall, SCU')
    expect(directionsUrl.searchParams.get('origin')).toBe('37.349600,-121.938000')
  })
})
