# TableFlow — Functional Specifications, Data Model & API Contract

## 1. Numbered Features (`F-01` to `F-10`)

Every backend handler, service function, and major frontend component must include a traceability comment referencing the exact Feature ID(s) it implements (e.g., `# Implements: F-02, F-03`).

### Authentication & Authorization — Amazon Cognito (`F-06`, `F-07`)

All users — both regular customers and restaurant managers — must register and log in through the **Amazon Cognito User Pool**. There are **no anonymous `manageToken` URLs**; the former email management-token link is removed.

* **Cognito User Pool Groups:**
  * **`Customers`** — default group for self-registered customers.
  * **`Managers`** — restaurant staff/administrators.
* **Public endpoints (no login required):** only `GET /restaurant` (`F-01`) and `GET /availability` (`F-02`), so visitors can browse hours and available tables before signing in to book.
* **Authenticated customer endpoints:** `POST /reservations` (`F-03`), `GET /reservations/my`, `PUT /reservations/{id}`, and `DELETE /reservations/{id}` (`F-06`) require a valid Cognito JWT belonging to the `Customers` or `Managers` group. Ownership is verified via the JWT `sub` claim: access is granted only when `reservation.userId == jwt.sub`.
* **Manager endpoints:** all `/admin/*` endpoints (`F-07`–`F-10`) require a valid Cognito JWT **and** membership in the `Managers` group (`cognito:groups` claim).
* **API Gateway:** Amazon API Gateway **HTTP API (v2)** (`AWS::ApiGatewayV2::Api`) with a native Cognito JWT Authorizer, built-in CORS, lower latency, ~70% lower cost than REST API, and native JWT claim forwarding (`sub`, `email`, `cognito:groups`). See `docs/API.md`.

### Customer Interface (Public Browsing + Authenticated Customers)

* **`F-01` Restaurant Details & Operating Hours:**
  * **Description:** Retrieves the restaurant's profile (name, opening hour, closing hour, average seating duration, and advance reminder window) so customers can view valid dates and time slots. Public — no authentication required.
  * **Trigger:** Customer opens the booking portal (`GET /restaurant`).
* **`F-02` Real-Time Table Availability Check:**
  * **Description:** Accepts a target `date`, `time`, and `guests` count, queries active tables matching the guest capacity, filters out locked/booked time slots, and returns available tables (plus nearby alternative time slots if full). Public — no authentication required.
  * **Trigger:** Customer searches for a table (`GET /availability`).
* **`F-03` Atomic Table Reservation:**
  * **Description:** Requires a valid Cognito JWT (`Customers` or `Managers`). Validates customer contact details (`customerName`, `customerEmail`, `phone`) and executes an atomic DynamoDB transaction (`TransactWriteItems`) to lock the table slot and persist the reservation record, preventing double-bookings under concurrent requests. The reservation's `userId` is set from the JWT `sub` claim (never from the client payload) and indexed via `UserIndex` (`GSI2`).
  * **Trigger:** Authenticated customer submits the booking form (`POST /reservations`).
* **`F-04` Immediate Email Confirmation (Asynchronous):**
  * **Description:** Listens to DynamoDB Streams (`INSERT` events on `RES#*` items) via `NotificationWorkerFunction` and sends an immediate confirmation email through Amazon SES containing the booking details and directing the customer to sign in to view/manage their reservations (e.g., `GET /reservations/my`). No `?id=<reservationId>&token=<manageToken>` self-service link is issued.
  * **Trigger:** DynamoDB Stream event after reservation creation.
* **`F-05` Automated Pre-Arrival Reminder Scheduling:**
  * **Description:** Creates a one-time scheduled task in Amazon EventBridge Scheduler during reservation creation (`F-03`), configured to trigger `ReminderWorkerFunction` several hours before the reservation time to send a reminder email via Amazon SES.
  * **Trigger:** EventBridge Scheduler execution prior to reservation time.
* **`F-06` Customer Self-Service View, Update & Cancellation:**
  * **Description:** Allows an authenticated customer to list their own reservations (`GET /reservations/my`, queried via `UserIndex`/`GSI2` by `USER#<userId>`), and to view, modify (date/time/guests with atomic re-locking), or cancel an individual reservation — releasing the table lock and deleting the scheduled EventBridge reminder. Requires a valid Cognito JWT (`Customers` or `Managers`); ownership is verified via the JWT `sub` claim (`reservation.userId == jwt.sub`), so a customer can only access their own reservations. No anonymous `manageToken` is used.
  * **Trigger:** Authenticated customer accesses `GET /reservations/my`, `GET /reservations/{id}`, `PUT /reservations/{id}`, or `DELETE /reservations/{id}` with a valid Cognito JWT.

### Restaurant Manager Interface (Authenticated — Cognito `Managers` Group)

* **`F-07` Manager Authentication & Role-Based Authorization:**
  * **Description:** Part of the unified Cognito authentication: both customers and managers register/login via the Amazon Cognito User Pool (`Customers` is the default group for self-registered users; `Managers` is assigned to restaurant staff/administrators). Manager endpoints are enforced by the API Gateway HTTP API's native Cognito JWT Authorizer, requiring a valid JWT containing the `Managers` group in the `cognito:groups` claim on all `/admin/*` endpoints.
  * **Trigger:** Manager logs into the admin portal.
* **`F-08` Manager Dashboard & Occupancy Metrics:**
  * **Description:** Retrieves daily and upcoming reservations for a selected date range (via `DateIndex`/`GSI1`) and calculates weekly occupancy percentages to assist with staff scheduling and inventory planning.
  * **Trigger:** Manager views dashboard (`GET /admin/reservations?from=...&to=...`).
* **`F-09` Table & Operating Hours Management:**
  * **Description:** Enables managers to add, update, or deactivate restaurant tables (table number, minimum/maximum seats) and update restaurant operating hours.
  * **Trigger:** Manager manages configuration (`GET/POST/PUT /admin/tables` and `PUT /admin/restaurant`).
* **`F-10` Manual Reservation Check-In, Update & Cancellation:**
  * **Description:** Allows managers to mark guests as checked-in, update reservation details, or cancel a reservation directly from the dashboard (releasing the slot lock and deleting the EventBridge reminder).
  * **Trigger:** Manager updates a booking (`PATCH /admin/reservations/{id}`).

---
