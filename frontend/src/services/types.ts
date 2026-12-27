/**
 * Shared frontend domain types.
 * Customer and manager response shapes beyond the live F-01/F-02/F-03
 * handlers are provisional until agreed with the backend team.
 */

export type ReservationStatus = 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED' | 'NO_SHOW'

export type Restaurant = {
  name: string
  openHour: string
  closeHour: string
  slotDurationMinutes: number
  reminderHoursBefore?: number
}

export type AvailableTable = {
  tableId: string
  tableNumber: number
  minSeats: number
  maxSeats: number
}

export type AvailabilityQuery = {
  date: string
  time: string
  guests: number
  /**
   * When editing: treat the table held by this reservation as free.
   * Honoured by the mock only; GET /availability does not support it yet.
   */
  excludeReservationId?: string
}

export type AvailabilityResult = {
  date: string
  time: string
  guests: number
  availableTables: AvailableTable[]
  /** Live API only: nearby free times, sent when the requested time is full. */
  alternatives?: Array<{ timeSlot: string; availableTables: AvailableTable[] }>
}

export type CreateReservationInput = {
  customerName: string
  customerEmail?: string
  phone: string
  date: string
  timeSlot: string
  guests: number
  tableId: string
}

export type CreateReservationResult = {
  message: string
  reservationId: string
  date: string
  timeSlot: string
  tableId: string
  guests: number
}

/** Provisional F-06 reservation shape. */
export type Reservation = {
  reservationId: string
  customerName: string
  customerEmail: string
  phone: string
  date: string
  timeSlot: string
  guests: number
  tableId: string
  status: ReservationStatus
  userId: string
  createdAt: string
}

/** Provisional F-06 update payload. */
export type UpdateReservationInput = {
  date: string
  timeSlot: string
  guests: number
  tableId: string
}

/** Provisional F-09 table shape. */
export type RestaurantTable = {
  tableId: string
  tableNumber: number
  minSeats: number
  maxSeats: number
  isActive: boolean
}

export type CreateTableInput = {
  tableNumber: number
  minSeats: number
  maxSeats: number
}

export type UpdateTableInput = {
  tableNumber?: number
  minSeats?: number
  maxSeats?: number
  isActive?: boolean
}

export type UpdateRestaurantInput = {
  name?: string
  openHour: string
  closeHour: string
  slotDurationMinutes: number
  reminderHoursBefore?: number
}

/** Provisional F-08 occupancy row. */
export type OccupancyStat = {
  date: string
  bookedTables: number
  activeTables: number
  percent: number
}

export type AdminReservationsQuery = {
  from: string
  to: string
}

export type AdminReservationsResult = {
  reservations: Reservation[]
  occupancy: OccupancyStat[]
}

/** Provisional F-10 manager patch payload. */
export type ManagerReservationAction =
  | { action: 'CHECK_IN' }
  | { action: 'CANCEL' }
  | {
      action: 'UPDATE'
      date: string
      timeSlot: string
      guests: number
      tableId: string
      customerName: string
      phone: string
    }

export type AuthUser = {
  sub: string
  email: string
  groups: string[]
}

export type AuthSession = AuthUser & {
  idToken: string
}

export type SignInInput = {
  email: string
  password: string
}

export type SignUpInput = {
  email: string
  password: string
}

export type ConfirmSignUpInput = {
  email: string
  code: string
}
