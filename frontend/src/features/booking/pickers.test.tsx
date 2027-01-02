// Implements: F-02 (only times that can still be booked take up space)
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SlotGrid, type SlotState } from './pickers'

afterEach(cleanup)

function renderGrid(states: Record<string, SlotState>) {
  render(
    <SlotGrid date="2026-12-24" slots={Object.keys(states)} value={null} stateOf={(slot) => states[slot]} ready onChange={() => {}} />,
  )
}

it('hides times that passed and keeps full ones visible', () => {
  renderGrid({ '18:00': 'past', '18:15': 'full', '18:30': 'open' })
  expect(screen.getAllByRole('radio').map((slot) => slot.textContent)).toEqual(['18:15', '18:30'])
})

it('says so when every time has passed', () => {
  renderGrid({ '18:00': 'past', '18:15': 'past' })
  expect(screen.queryByRole('radio')).toBeNull()
  expect(screen.getByText(/כבר עברו/)).toBeInTheDocument()
})
