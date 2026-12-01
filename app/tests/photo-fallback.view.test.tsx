// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import { PhotoOrGreetings } from '../src/view/Greetings'

describe('event photo fallback', () => {
  it('swaps a photo that fails to load for the Greetings card', () => {
    const { container } = render(<PhotoOrGreetings src="/api/events/photo/x" alt="" location="Benson Memorial Center" />)
    const img = container.querySelector('img.sq-photo')!
    expect(img).toBeTruthy()
    fireEvent.error(img)
    expect(container.querySelector('img.sq-photo')).toBeNull()
    expect(container.querySelector('.sq-greet')).toBeTruthy()
  })
})
