import { beforeEach, describe, expect, it } from 'vitest'
import { createMockStore } from './store'

describe('createMockStore', () => {
  let store: ReturnType<typeof createMockStore>

  beforeEach(() => {
    store = createMockStore()
  })

  it('seeds restaurant settings and tables used by availability', async () => {
    const restaurant = store.getRestaurant()
    const availability = store.getAvailability({
      date: '2026-12-21',
      time: '18:00',
      guests: 2,
    })

    expect(restaurant.name).toBe('Cafe Lin')
    expect(restaurant.openHour).toBe('12:00')
    expect(availability.availableTables.length).toBeGreaterThan(0)
  })

  it('hides a table from availability after a reservation locks that slot', () => {
    const before = store.getAvailability({
      date: '2026-12-21',
      time: '18:00',
      guests: 2,
    })
    const tableId = before.availableTables[0]?.tableId
    expect(tableId).toBeDefined()

    store.createReservation({
      userId: 'user-1',
      customerName: 'Ada Lovelace',
      customerEmail: 'ada@example.com',
      phone: '0501234567',
      date: '2026-12-21',
      timeSlot: '18:00',
      guests: 2,
      tableId: tableId!,
    })

    const after = store.getAvailability({
      date: '2026-12-21',
      time: '18:00',
      guests: 2,
    })

    expect(after.availableTables.map((table) => table.tableId)).not.toContain(tableId)
  })

  it('holds a table for the whole seating, not only its start time', () => {
    const booking = { userId: 'user-1', customerName: 'Ada', phone: '0501234567', date: '2026-12-21', guests: 2, tableId: '1' }
    store.createReservation({ ...booking, timeSlot: '18:00' })

    expect(() => store.createReservation({ ...booking, timeSlot: '18:15' })).toThrow('already booked')
    expect(() => store.createReservation({ ...booking, timeSlot: '16:45' })).toThrow('already booked')
    expect(store.createReservation({ ...booking, timeSlot: '16:30' }).status).toBe('CONFIRMED')
    expect(store.createReservation({ ...booking, timeSlot: '19:30' }).status).toBe('CONFIRMED')
  })

  it('returns a cancelled table to availability', () => {
    const tableId = store.getAvailability({
      date: '2026-12-21',
      time: '19:30',
      guests: 2,
    }).availableTables[0]!.tableId

    const reservation = store.createReservation({
      userId: 'user-1',
      customerName: 'Ada Lovelace',
      customerEmail: 'ada@example.com',
      phone: '0501234567',
      date: '2026-12-21',
      timeSlot: '19:30',
      guests: 2,
      tableId,
    })

    store.cancelReservation(reservation.reservationId, 'user-1')

    const after = store.getAvailability({
      date: '2026-12-21',
      time: '19:30',
      guests: 2,
    })

    expect(after.availableTables.map((table) => table.tableId)).toContain(tableId)
  })

  it('applies manager hour changes to later slot generation inputs', () => {
    store.updateRestaurant({
      openHour: '17:00',
      closeHour: '22:00',
      slotDurationMinutes: 60,
    })

    expect(store.getRestaurant()).toMatchObject({
      openHour: '17:00',
      closeHour: '22:00',
      slotDurationMinutes: 60,
    })
  })

  it('removes a deactivated table from availability', () => {
    store.updateTable('1', { isActive: false })

    const availability = store.getAvailability({
      date: '2026-12-21',
      time: '18:00',
      guests: 2,
    })

    expect(availability.availableTables.map((table) => table.tableId)).not.toContain('1')
  })

  it('lets a manager check in a reservation stored for that booking', () => {
    const tableId = store.getAvailability({
      date: '2026-12-21',
      time: '18:00',
      guests: 4,
    }).availableTables[0]!.tableId

    const reservation = store.createReservation({
      userId: 'user-1',
      customerName: 'Ada Lovelace',
      customerEmail: 'ada@example.com',
      phone: '0501234567',
      date: '2026-12-21',
      timeSlot: '18:00',
      guests: 4,
      tableId,
    })

    const updated = store.patchReservationAsManager(reservation.reservationId, {
      action: 'CHECK_IN',
    })

    expect(updated.status).toBe('CHECKED_IN')
    expect(store.getReservation(reservation.reservationId).status).toBe('CHECKED_IN')
  })

  it('counts the edited reservation\'s own table as free, and no one else\'s', () => {
    const slot = { date: '2026-12-21', timeSlot: '18:00' }
    const book = (tableId: string) =>
      store.createReservation({
        ...slot,
        userId: 'user-1',
        customerName: 'Ada Lovelace',
        phone: '0501234567',
        guests: 2,
        tableId,
      })
    const own = book('1')
    for (const tableId of ['2', '3', '4']) book(tableId)
    const query = { date: slot.date, time: slot.timeSlot, guests: 1 }

    expect(store.getAvailability(query).availableTables).toEqual([])
    expect(
      store
        .getAvailability({ ...query, excludeReservationId: own.reservationId })
        .availableTables.map((table) => table.tableId),
    ).toEqual(['1'])
  })

  it('releases the table of a no-show, but only 15 minutes after the start', () => {
    const slot = { date: '2026-12-21', timeSlot: '18:00' }
    const tableId = '3'
    const booking = store.createReservation({
      ...slot,
      userId: 'user-1',
      customerName: 'Ada Lovelace',
      phone: '0501234567',
      guests: 3,
      tableId,
    })
    const at = (time: string) => new Date(`2026-12-21T${time}:00`)
    const free = () =>
      store.getAvailability({ date: slot.date, time: slot.timeSlot, guests: 3 }).availableTables.map((t) => t.tableId)

    expect(() => store.markNoShow(booking.reservationId, at('18:14'))).toThrow('15 minutes')
    expect(free()).not.toContain(tableId)

    expect(store.markNoShow(booking.reservationId, at('18:15')).status).toBe('NO_SHOW')
    expect(free()).toContain(tableId)
    expect(() => store.markNoShow(booking.reservationId, at('18:30'))).toThrow('Cannot mark as no-show')
  })
})
