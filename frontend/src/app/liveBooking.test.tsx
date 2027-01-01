// Implements: F-03, F-06 (confirmation does not depend on reading the booking back)
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import { addDays, todayIso } from '../lib/dates'
import { resolveRuntimeConfig } from '../services/config'
import { createServices } from '../services/createServices'
import { ApiError } from '../services/errors'
import { AuthProvider } from './AuthProvider'
import { AppRouter } from './router'
import { ServicesProvider } from './ServicesContext'

it('confirms a live booking without reading it back', async () => {
  sessionStorage.clear()
  const mock = createServices(resolveRuntimeConfig({}))
  await mock.auth.signIn({ email: 'customer@tableflow.local', password: 'Password1' })
  const services = {
    ...mock,
    mode: { dataMode: 'live', authMode: 'cognito' } as const,
    reservations: {
      ...mock.reservations,
      getById: () => Promise.reject(new ApiError(404, 'not stored locally')),
    },
  }
  const user = userEvent.setup()
  render(
    <ServicesProvider services={services}>
      <AuthProvider>
        <MemoryRouter initialEntries={[`/book?restaurant=MAIN&date=${addDays(todayIso(), 2)}&time=19:30&guests=2`]}>
          <AppRouter />
        </MemoryRouter>
      </AuthProvider>
    </ServicesProvider>,
  )

  await user.type(await screen.findByLabelText('שם מלא'), 'דנה')
  await user.type(screen.getByLabelText('טלפון'), '050-1234567')
  await user.click(screen.getByRole('button', { name: 'אישור הזמנה' }))

  expect(await screen.findByRole('heading', { name: 'השולחן שלך שמור' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'להזמנות שלי' })).toBeInTheDocument()
})
