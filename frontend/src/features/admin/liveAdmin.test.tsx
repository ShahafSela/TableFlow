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
  return { updateTable }
}

describe('manager screens in live mode', () => {
  beforeEach(() => sessionStorage.clear())
  afterEach(cleanup)

  it('shows an off-grid booking and the server occupancy, without check-in', async () => {
    await renderLive('/admin')

    const map = within(await screen.findByRole('table'))
    expect(map.getByRole('columnheader', { name: /20:15/ })).toBeInTheDocument()
    expect(map.getByText('נועה')).toBeInTheDocument()
    expect(screen.getByText(/שולחן 7/)).toBeInTheDocument()
    expect(screen.getByText('תפוסה היום').parentElement).toHaveTextContent('37%')
    expect(screen.queryByRole('button', { name: 'סימון הגעה' })).not.toBeInTheDocument()
    expect(screen.queryByText('הגיע')).not.toBeInTheDocument()
    expect(screen.queryByText(/נתוני הדגמה/)).not.toBeInTheDocument()
  })

  it('hides check-in, edit and cancel on the reservations screen', async () => {
    await renderLive('/admin/reservations')

    expect(await screen.findByText('נועה')).toBeInTheDocument()
    for (const name of ['סימון הגעה', 'עריכה', 'ביטול', 'הגיע']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
  })

  it('keeps a deactivated table deactivated when it is edited', async () => {
    const user = userEvent.setup()
    const { updateTable } = await renderLive('/admin/tables', { ...tables[0]!, isActive: false })

    await user.click(await screen.findByRole('button', { name: 'עריכה' }))
    await user.click(screen.getByRole('button', { name: 'שמירה' }))

    expect(updateTable).toHaveBeenCalledWith('t-a', { tableNumber: 7, minSeats: 2, maxSeats: 4, isActive: false })
  })
})
