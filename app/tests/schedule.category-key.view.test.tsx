// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CategoryKey } from '../src/view/ScheduleModes'
import type { PlanStubModel } from '../src/controller/presentSchedule'

const stub = (id: string, title: string, overlap = false) =>
  ({ id, title, host: 'Club', description: '', location: 'Library', ...(overlap ? { overlap: { text: 'overlaps' } } : {}) }) as unknown as PlanStubModel

describe('My Schedule colour key', () => {
  it('stays hidden when every plan shares one colour', () => {
    const { container } = render(<CategoryKey stubs={[stub('a', 'Study hall'), stub('b', 'Office hours')]} />)
    expect(container.querySelector('.sqm-key')).toBeNull()
  })

  it('appears once there are two things to tell apart', () => {
    render(<CategoryKey stubs={[stub('a', 'Study hall', true), stub('b', 'Office hours')]} />)
    expect(screen.getByRole('list', { name: 'Colour key' })).toBeTruthy()
    expect(screen.getByText('overlap')).toBeTruthy()
  })
})
