// Implements: F-08, F-09, F-10 (manager screens against the live service shape)
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../app/AuthProvider'
import { AppRouter } from '../../app/router'
import { ServicesProvider } from '../../app/ServicesContext'
import { todayIso } from '../../lib/dates'
import { resolveRuntimeConfig } from '../../services/config'
import { createServices } from '../../services/createServices'
import type { Reservation, RestaurantTable } from '../../services/types'

const tables: RestaurantTable[] = [{ tableId: 't-a', tableNumber: 7, minSeats: 2, maxSeats: 4, isActive: true }]

// 20:15 is not on the 90-minute grid that starts at 12:00
const booking: Reservation = {
  reservationId: 'abc12345',
  customerName: 'נועה',
  customerEmail: 'noa@example.com',
  phone: '0501234567',
  date: todayIso(),
  timeSlot: '20:15',
  guests: 2,
  tableId: 't-a',
  status: 'CONFIRMED',
  userId: 'sub-1',
  createdAt: '',
}

async function renderLive(path: string, table = tables[0]!) {
  const mock = createServices(resolveRuntimeConfig({}))
  await mock.auth.signIn({ email: 'manager@tableflow.local', password: 'Password1' })
  const updateTable = vi.fn().mockResolvedValue(table)
  const patchReservation = vi.fn().mockResolvedValue(booking)
  const services = {
    ...mock,
    mode: { dataMode: 'live', authMode: 'cognito' } as const,
    admin: {
      ...mock.admin,
      listTables: async () => [table],
      listReservations: async () => ({
        reservations: [booking],
        occupancy: [{ date: todayIso(), bookedTables: 1, activeTables: 1, percent: 37 }],
      }),
      updateTable,
      patchReservation,
    },
  }
  render(
    <ServicesProvider services={services}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <AppRouter />
        </MemoryRouter>
      </AuthProvider>
    </ServicesProvider>,
  )
  return { updateTable, patchReservation }
}

describe('manager screens in live mode', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('shows an off-grid booking and the server occupancy, and checks the guest in', async () => {
    const user = userEvent.setup()
    const { patchReservation } = await renderLive('/admin')

    const map = within(await screen.findByRole('table'))
    expect(map.getByRole('columnheader', { name: /20:15/ })).toBeInTheDocument()
    expect(map.getByText('נועה')).toBeInTheDocument()
    // Seated 20:15-21:45, so the 21:00 column is taken too
    expect(map.getByText('המשך')).toBeInTheDocument()
    expect(screen.getByText(/שולחן 7/)).toBeInTheDocument()
    expect(screen.getByText('תפוסה היום').parentElement).toHaveTextContent('37%')
    expect(screen.queryByText(/נתוני הדגמה/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'סימון הגעה' }))
    expect(patchReservation).toHaveBeenCalledWith('abc12345', { action: 'CHECK_IN' })
  })

  it('cancels a booking from the reservations screen', async () => {
    const user = userEvent.setup()
    const { patchReservation } = await renderLive('/admin/reservations')

    await user.click(await screen.findByRole('button', { name: 'ביטול' }))
    await user.click(screen.getByRole('button', { name: 'כן, לבטל' }))

    expect(patchReservation).toHaveBeenCalledWith('abc12345', { action: 'CANCEL' })
  })

  it('keeps a deactivated table deactivated when it is edited', async () => {
    const user = userEvent.setup()
    const { updateTable } = await renderLive('/admin/tables', { ...tables[0]!, isActive: false })

    await user.click(await screen.findByRole('button', { name: 'עריכה' }))
    await user.click(screen.getByRole('button', { name: 'שמירה' }))

    expect(updateTable).toHaveBeenCalledWith('t-a', { tableNumber: 7, minSeats: 2, maxSeats: 4, isActive: false })
  })
})
