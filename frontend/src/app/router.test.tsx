import { cleanup, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { renderApp, renderSignedIn } from '../test/renderApp'

describe('AppRouter', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('opens on the login screen for guests', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'כניסה' })).toBeInTheDocument()
  })

  it('shows the restaurant home to signed-in customers', async () => {
    await renderSignedIn('/')
    expect(await screen.findByRole('heading', { name: 'Cafe Lin' })).toBeInTheDocument()
  })

  it.each([
    ['customer@tableflow.local', 'Cafe Lin'],
    ['manager@tableflow.local', 'סקירה'],
  ])('lands %s on the right screen after signing in from the home page', async (email, landing) => {
    const user = userEvent.setup()
    renderApp('/')
    await user.type(await screen.findByLabelText('אימייל'), email)
    await user.type(screen.getByLabelText('סיסמה'), 'Password1')
    await user.click(screen.getByRole('button', { name: 'כניסה' }))
    if (landing === 'סקירה') expect(await screen.findByRole('link', { name: landing })).toBeInTheDocument()
    else expect(await screen.findByRole('heading', { name: landing })).toBeInTheDocument()
  })

  it('renders a not-found state for unknown routes', async () => {
    renderApp('/missing')
    expect(await screen.findByRole('heading', { name: 'הדף לא נמצא' })).toBeInTheDocument()
  })

  it('sends guests from reservations to login', async () => {
    renderApp('/reservations')
    expect(await screen.findByRole('heading', { name: 'כניסה' })).toBeInTheDocument()
  })
})
