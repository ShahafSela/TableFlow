# TableFlow — Functional Specifications, Data Model & API Contract

## 1. Numbered Features (`F-01` to `F-10`)

Every backend handler, service function, and major frontend component must include a traceability comment referencing the exact Feature ID(s) it implements (e.g., `# Implements: F-02, F-03`).

### Customer Interface (Public Access)

* **`F-01` Restaurant Details & Operating Hours:**
  * **Description:** Retrieves the restaurant's profile (name, opening hour, closing hour, average seating duration, and advance reminder window) so customers can view valid dates and time slots.
  * **Trigger:** Customer opens the booking portal (`GET /restaurant`).
* **`F-02` Real-Time Table Availability Check:**
  * **Description:** Accepts a target `date`, `time`, and `guests` count, queries active tables matching the guest capacity, filters out locked/booked time slots, and returns available tables (plus nearby alternative time slots if full).
  * **Trigger:** Customer searches for a table (`GET /availability`).
* **`F-03` Atomic Table Reservation:**
  * **Description:** Validates customer contact details (`customerName`, `customerEmail`, `phone`) and executes an atomic DynamoDB transaction (`TransactWriteItems`) to lock the table slot and persist the reservation record, preventing double-bookings under concurrent requests.
  * **Trigger:** Customer submits the booking form (`POST /reservations`).
* **`F-04` Immediate Email Confirmation (Asynchronous):**
  * **Description:** Listens to DynamoDB Streams (`INSERT` events on `RES#*` items) via `NotificationWorkerFunction` and sends an immediate confirmation email through Amazon SES containing booking details and a unique self-service management link (`?id=<reservationId>&token=<manageToken>`).
  * **Trigger:** DynamoDB Stream event after reservation creation.
* **`F-05` Automated Pre-Arrival Reminder Scheduling:**
  * **Description:** Creates a one-time scheduled task in Amazon EventBridge Scheduler during reservation creation (`F-03`), configured to trigger `ReminderWorkerFunction` several hours before the reservation time to send a reminder email via Amazon SES.
  * **Trigger:** EventBridge Scheduler execution prior to reservation time.
* **`F-06` Customer Self-Service View, Update & Cancellation:**
  * **Description:** Allows a customer to view, modify (date/time/guests with atomic re-locking), or cancel their reservation via the unique `manageToken` link from their email—releasing the table lock and deleting the scheduled EventBridge reminder.
  * **Trigger:** Customer accesses `GET /reservations/{id}`, `PUT /reservations/{id}`, or `DELETE /reservations/{id}` with a valid `token`.

### Restaurant Manager Interface (Authenticated — Cognito `Managers` Group)

* **`F-07` Manager Authentication & Role-Based Authorization:**
  * **Description:** Authenticates restaurant staff via Amazon Cognito User Pool and issues a JWT containing the `Managers` group claim, enforced by API Gateway Cognito Authorizer on all `/admin/*` endpoints.
  * **Trigger:** Manager logs into the admin portal.
* **`F-08` Manager Dashboard & Occupancy Metrics:**
  * **Description:** Retrieves daily and upcoming reservations for a selected date range and calculates weekly occupancy percentages to assist with staff scheduling and inventory planning.
  * **Trigger:** Manager views dashboard (`GET /admin/reservations?from=...&to=...`).
* **`F-09` Table & Operating Hours Management:**
  * **Description:** Enables managers to add, update, or deactivate restaurant tables (table number, minimum/maximum seats) and update restaurant operating hours.
  * **Trigger:** Manager manages configuration (`GET/POST/PUT /admin/tables` and `PUT /admin/restaurant`).
* **`F-10` Manual Reservation Check-In, Update & Cancellation:**
  * **Description:** Allows managers to mark guests as checked-in, update reservation details, or cancel a reservation directly from the dashboard (releasing the slot lock and deleting the EventBridge reminder).
  * **Trigger:** Manager updates a booking (`PATCH /admin/reservations/{id}`).

---


