import type {
  AdminReservationsQuery,
  AdminReservationsResult,
  AuthSession,
  AvailabilityQuery,
  AvailabilityResult,
  ConfirmSignUpInput,
  CreateReservationInput,
  CreateReservationResult,
  CreateTableInput,
  DayAvailabilityQuery,
  ManagerReservationAction,
  Reservation,
  ResetPasswordInput,
  Restaurant,
  RestaurantSummary,
  RestaurantTable,
  SignInInput,
  SignUpInput,
  UpdateReservationInput,
  UpdateRestaurantInput,
  UpdateTableInput,
} from './types'

export interface RestaurantService {
  listRestaurants(): Promise<RestaurantSummary[]>
  /** Defaults to the selected restaurant. */
  getRestaurant(restaurantId?: string): Promise<Restaurant>
}

export interface AvailabilityService {
  getAvailability(query: AvailabilityQuery): Promise<AvailabilityResult>
  /** Every start time on the date that still has a table for the party. */
  getOpenTimes(query: DayAvailabilityQuery): Promise<string[]>
}

export interface ReservationService {
  create(input: CreateReservationInput): Promise<CreateReservationResult>
  listMine(): Promise<Reservation[]>
  getById(id: string): Promise<Reservation>
  update(id: string, input: UpdateReservationInput): Promise<Reservation>
  cancel(id: string): Promise<void>
}

export interface AdminService {
  listReservations(query: AdminReservationsQuery): Promise<AdminReservationsResult>
  patchReservation(id: string, action: ManagerReservationAction): Promise<Reservation>
  /** F-11: free the table of a guest who did not arrive (allowed 15 minutes after the start). */
  markNoShow(id: string): Promise<void>
  listTables(): Promise<RestaurantTable[]>
  createTable(input: CreateTableInput): Promise<RestaurantTable>
  updateTable(tableId: string, input: UpdateTableInput): Promise<RestaurantTable>
  updateRestaurant(input: UpdateRestaurantInput): Promise<Restaurant>
}

export interface AuthService {
  signUp(input: SignUpInput): Promise<void>
  confirmSignUp(input: ConfirmSignUpInput): Promise<void>
  signIn(input: SignInInput): Promise<AuthSession>
  /** Emails a code. Resolves for unknown addresses too, so it never reveals who has an account. */
  requestPasswordReset(email: string): Promise<void>
  resetPassword(input: ResetPasswordInput): Promise<void>
  signOut(): Promise<void>
  getSession(): Promise<AuthSession | null>
  getIdToken(): Promise<string | null>
}

/** Which restaurant the customer or manager is looking at. */
export interface RestaurantSelection {
  get(): string
  set(restaurantId: string): void
  subscribe(listener: () => void): () => void
}

export type AppServices = {
  selection: RestaurantSelection
  mode: {
    dataMode: 'mock' | 'live'
    authMode: 'mock' | 'cognito'
  }
  restaurant: RestaurantService
  availability: AvailabilityService
  reservations: ReservationService
  admin: AdminService
  auth: AuthService
}
