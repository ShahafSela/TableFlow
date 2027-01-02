import { Route, Routes } from 'react-router-dom'
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage'
import { AdminReservationsPage } from '../features/admin/AdminReservationsPage'
import { AdminSettingsPage } from '../features/admin/AdminSettingsPage'
import { AdminTablesPage } from '../features/admin/AdminTablesPage'
import { ConfirmPage } from '../features/auth/ConfirmPage'
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage'
import { LoginPage } from '../features/auth/LoginPage'
import { SignupPage } from '../features/auth/SignupPage'
import { BookPage } from '../features/booking/BookPage'
import { ConfirmedPage } from '../features/booking/ConfirmedPage'
import { ReservationDetailPage } from '../features/reservations/ReservationDetailPage'
import { ReservationEditPage } from '../features/reservations/ReservationEditPage'
import { ReservationsPage } from '../features/reservations/ReservationsPage'
import { RestaurantPage } from '../features/restaurant/RestaurantPage'
import { RestaurantsPage } from '../features/restaurant/RestaurantsPage'
import { ForbiddenPage, NotFoundPage } from '../features/system/SystemPages'
import { ManagerRoute, ProtectedRoute } from './guards'
import { AuthLayout } from './layouts/AuthLayout'
import { CustomerLayout } from './layouts/CustomerLayout'
import { ManagerLayout } from './layouts/ManagerLayout'

export function AppRouter() {
  return (
    <Routes>
      <Route element={<CustomerLayout />}>
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <RestaurantsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/restaurants/:restaurantId"
          element={
            <ProtectedRoute>
              <RestaurantPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/book"
          element={
            <ProtectedRoute>
              <BookPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reservations"
          element={
            <ProtectedRoute>
              <ReservationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reservations/:id"
          element={
            <ProtectedRoute>
              <ReservationDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reservations/:id/edit"
          element={
            <ProtectedRoute>
              <ReservationEditPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reservations/:id/confirmed"
          element={
            <ProtectedRoute>
              <ConfirmedPage />
            </ProtectedRoute>
          }
        />
        <Route path="/forbidden" element={<ForbiddenPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/confirm" element={<ConfirmPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route
        element={
          <ManagerRoute>
            <ManagerLayout />
          </ManagerRoute>
        }
      >
        <Route path="/admin" element={<AdminDashboardPage />} />
        <Route path="/admin/reservations" element={<AdminReservationsPage />} />
        <Route path="/admin/tables" element={<AdminTablesPage />} />
        <Route path="/admin/settings" element={<AdminSettingsPage />} />
      </Route>
    </Routes>
  )
}
