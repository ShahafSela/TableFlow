// Implements: F-01, F-02 (customers pick a time only; tables are assigned automatically)
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderSignedIn } from '../../test/renderApp'

describe('HomePage booking', () => {
  it('enables the CTA once a time is chosen, with no table selection', async () => {
    const user = userEvent.setup()
    await renderSignedIn('/')

    await screen.findByRole('heading', { name: 'Cafe Lin' })
    const cta = screen.getByRole('button', { name: 'בחרו שעה' })
    expect(cta).toBeDisabled()

    // Tomorrow, so no slot is in the past regardless of the clock.
    const days = screen.getAllByRole('radiogroup')[0]
    await user.click(within(days).getAllByRole('radio')[1])

    const slot = await screen.findByRole('radio', { name: '19:30' })
    await user.click(slot)

    expect(screen.getByRole('button', { name: 'המשך לפרטי ההזמנה' })).toBeEnabled()
    expect(screen.queryByText(/שולחן \d/)).toBeNull()
  })
})
