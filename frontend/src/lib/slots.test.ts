import { describe, expect, it } from 'vitest'
import { endsAtClosing, generateTimeSlots, isValidBookingSlot } from './slots'

const restaurantHours = {
  openHour: '12:00',
  closeHour: '23:00',
  slotDurationMinutes: 90,
}

describe('generateTimeSlots', () => {
  it('starts at opening time and steps by a quarter hour', () => {
    expect(generateTimeSlots(restaurantHours)[0]).toBe('12:00')
    expect(generateTimeSlots(restaurantHours)[1]).toBe('12:15')
    expect(generateTimeSlots({ ...restaurantHours, openHour: '12:10' })[0]).toBe('12:15')
  })

  it('offers the last slot half an hour before closing', () => {
    const slots = generateTimeSlots(restaurantHours)

    expect(slots).toContain('22:15')
    expect(slots).not.toContain('22:45')
    expect(slots.at(-1)).toBe('22:30')
  })

  it('returns no slots when opening is under half an hour before close', () => {
    expect(
      generateTimeSlots({
        openHour: '22:45',
        closeHour: '23:00',
        slotDurationMinutes: 90,
      }),
    ).toEqual([])
  })
})

describe('endsAtClosing', () => {
  it('flags only seatings that closing time cuts short', () => {
    expect(endsAtClosing('21:30', restaurantHours)).toBe(false)
    expect(endsAtClosing('21:45', restaurantHours)).toBe(true)
  })
})

describe('isValidBookingSlot', () => {
  it('accepts a generated slot inside operating hours', () => {
    expect(isValidBookingSlot('18:00', restaurantHours)).toBe(true)
  })

  it('rejects times that are off the quarter hour or past the last valid slot', () => {
    expect(isValidBookingSlot('18:15', restaurantHours)).toBe(true)
    expect(isValidBookingSlot('18:10', restaurantHours)).toBe(false)
    expect(isValidBookingSlot('22:45', restaurantHours)).toBe(false)
    expect(isValidBookingSlot('11:00', restaurantHours)).toBe(false)
  })
})
