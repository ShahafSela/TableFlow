/**
 * Shared frontend domain types.
 * Manager response shapes beyond the live F-01/F-02/F-03/F-06
 * handlers are provisional until agreed with the backend team.
 */

export type ReservationStatus = 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED' | 'NO_SHOW'

export type RestaurantSummary = {
  restaurantId: string
  name: string
  openHour?: string
  closeHour?: string
}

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
  /** When editing: treat the table held by this reservation as free. */
  excludeReservationId?: string
  /** Defaults to the selected restaurant. */
  restaurantId?: string
}

export type DayAvailabilityQuery = Omit<AvailabilityQuery, 'time'>

export type AvailabilityResult = {
  date: string
  time: string
  guests: number
  availableTables: AvailableTable[]
  /** Live API only: nearby free times, sent when the requested time is full. */
  alternatives?: Array<{ timeSlot: string; availableTables: AvailableTable[] }>
}

export type CreateReservationInput = {
  /** Defaults to the selected restaurant. */
  restaurantId?: string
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

/** F-06 reservation shape. Records made before F-06 have no createdAt. */
export type Reservation = {
  reservationId: string
  restaurantId?: string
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

/** F-06 update payload. */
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

/** The API replaces the whole table record, so every field is required. */
export type UpdateTableInput = CreateTableInput & {
  isActive: boolean
}

export type UpdateRestaurantInput = {
  name: string
  openHour: string
  closeHour: string
  slotDurationMinutes: number
  reminderHoursBefore?: number
}

/** F-08: percent is booked table time out of active tables x opening hours. */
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

/** F-10 manager patch payload. */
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

export type ResetPasswordInput = {
  email: string
  code: string
  password: string
}

export type ConfirmSignUpInput = {
  email: string
  code: string
}
