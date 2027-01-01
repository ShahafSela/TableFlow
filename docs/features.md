# TableFlow — Functional Specifications

> Last updated: 2027-01-01. Keep this file current whenever a feature ships.

---

## Feature Status

| ID | Feature | Status | Handler |
|---|---|---|---|
| F-01 | Restaurant details & operating hours | ✅ Done & tested | `booking_handler.py` |
| F-02 | Real-time availability + alternative slots | ✅ Done & tested | `booking_handler.py` |
| F-03 | Atomic table reservation | ✅ Done & tested | `booking_handler.py` |
| F-04 | Email confirmation via DynamoDB Streams + Gmail SMTP | ✅ Done & live-tested | `notification_handler.py` |
| F-05 | Pre-arrival reminder via EventBridge Scheduler + Gmail SMTP | ✅ Done & live-tested | `reminder_handler.py` |
| F-06 | Customer self-service: list, view, modify, cancel | ✅ Done & live-tested | `booking_handler.py` |
| F-07 | Cognito RBAC + Post-Confirmation auto-group trigger | ✅ Done & deployed | `post_confirmation_handler.py` |
| F-08 | Manager dashboard — reservations + occupancy metrics | ✅ Done & live-tested | `admin_handler.py` |
| F-09 | Table & restaurant config management | ✅ Done | `admin_handler.py` |
| F-10 | Manager check-in, edit, cancel | ✅ Done & live-tested | `admin_handler.py` |
| F-11 | No-show table release (15-min grace period) | ✅ Done | `admin_handler.py` |

---

## Shared Module: `reservation_utils.py`

Shared by both `booking_handler.py` and `admin_handler.py`. Exports:

- `get_interval_slots(start_time, duration_minutes, step_minutes)` — splits a booking window into 15-min slot strings
- `validate_booking_time(date_str, time_str, open_hour, close_hour, duration_minutes)` — validates against opening hours, past-time, and 15-min increments; also enforces strict `HH:MM` format to prevent lock key mismatches
- `lock_key(restaurant_id, date_str, slot, table_id)` — canonical `(PK, SK)` tuple for a slot lock
- `schedule_reminder(reservation_id, schedule_name, date_str, time_slot, hours_before)` — creates EventBridge Scheduler one-time task; never raises
- `delete_reminder(schedule_name)` — deletes the schedule; ignores `ResourceNotFoundException`
- `ISRAEL_TZ` — `ZoneInfo("Asia/Jerusalem")` used consistently across all time operations

---

## Feature Specs

### F-01 — Restaurant Details & Operating Hours

- **Endpoints:**
  - `GET /restaurant?restaurantId=<id>` — returns single restaurant config
  - `GET /restaurants` — lists all restaurants (scans for `SK=CONFIG` items, sorted by name)
- **Auth:** Public
- **Handler:** `booking_handler.py → get_restaurant`, `list_restaurants`
- **DynamoDB:** `GetItem PK=RESTAURANT#<id> SK=CONFIG`
- **Config fields:** `name`, `openHour`, `closeHour`, `slotDurationMinutes`, `reminderHoursBefore`

---

### F-02 — Real-Time Availability + Alternative Slots

- **Endpoint:** `GET /availability?restaurantId=<id>&date=YYYY-MM-DD&time=HH:MM&guests=N[&excludeReservationId=<id>]`
- **Auth:** Public
- **Handler:** `booking_handler.py → get_availability`, `find_alternative_slots`
- **What it does:**
  - Fetches active tables matching `minSeats ≤ guests ≤ maxSeats`.
  - Queries `LOCK#<restaurantId>#<date>#<slot>` across all 6 interval slots.
  - `excludeReservationId` — when a customer is editing their own reservation, passes their existing locks so their own table shows as available. Implemented via `reservation_locks()` returning a `frozenset` of `(slot, SK)` pairs excluded from the lock check.
  - When `availableTables` is empty, calls `find_alternative_slots` to return up to 4 nearby slots within ±120 minutes, sorted by closest distance to the requested time.
- **Response:**
  ```json
  {
    "availableTables": [...],
    "alternatives": [{ "timeSlot": "19:45", "availableTables": [...] }]
  }
  ```
- **Whole day:** leave out `time` to get `{ "openTimes": ["12:00", "12:15", ...] }`, every start time in 15-minute steps with a table free for the full seating (`find_open_times`). The booking and edit screens use this, so a day costs one request.
- **Frontend note:** show `alternatives` as clickable suggestions when `availableTables` is empty. Pass `excludeReservationId` when rendering the edit form for an existing reservation.

---

### F-03 — Atomic Table Reservation

- **Endpoint:** `POST /reservations`
- **Auth:** `Customers` or `Managers`
- **Handler:** `booking_handler.py → create_reservation`
- **What it does:**
  - Validates all required fields, `guests` type, booking time, table existence, and capacity.
  - `customerEmail` taken from JWT `email` claim only — never from request body.
  - `userId` set from JWT `sub` — never from request body.
  - `TransactWriteItems` atomically: 6 × `Put LOCK` with `attribute_not_exists(PK)` + 1 × `Put RES`.
  - Returns `409` if any slot is already taken.
  - Schedules EventBridge reminder (F-05).
  - Stores `createdAt`, `userId`, `scheduleName`, `lockedSlots` on the reservation record.

---

### F-04 — Email Confirmation

- **Trigger:** DynamoDB Stream `INSERT`/`MODIFY` on `RES#*` items → `TableFlow-NotificationWorker-dev`
- **Handler:** `notification_handler.py`
- **Helper:** `email_utils.py` — Gmail SMTP via `smtplib.SMTP_SSL("smtp.gmail.com", 465)`
- **Events handled:**
  - `INSERT` → "Reservation confirmed"
  - `MODIFY` status → `CANCELLED` → "Reservation cancelled"
  - `MODIFY` any of `date`, `timeSlot`, `guests`, `tableId` → "Reservation updated"
  - All other events ignored.
- **Error handling:** SMTP errors returned as `batchItemFailures` for retry. After 3 retries, record goes to `TableFlowStreamDLQ-dev` (SQS, 3-day retention).
- **Sender:** `tableflow.noreply@gmail.com` (env: `SMTP_EMAIL`, `SMTP_APP_PASSWORD`)

---

### F-05 — Pre-Arrival Reminder

- **Trigger:** EventBridge Scheduler one-time task → `TableFlow-ReminderWorker-dev`
- **Handler:** `reminder_handler.py`
- **What it does:**
  - Fires `reminderHoursBefore` hours before reservation (default 3h, configurable per restaurant).
  - Skips if reservation is not `CONFIRMED` or `customerEmail` is missing (handles cancellations after scheduling).
  - If booking is made less than `reminderHoursBefore` hours before the reservation, reminder is skipped silently.
  - Schedule stored as `scheduleName` on the reservation for deletion on cancel/edit.
  - `delete_reminder` is called on cancel (F-06), manager cancel (F-10), and rescheduled edits.

---

### F-06 — Customer Self-Service

- **Endpoints:**
  - `GET /reservations/my` — list caller's own reservations
  - `GET /reservations/{reservationId}` — get one reservation
  - `PUT /reservations/{reservationId}` — modify date/time/table/guests/name/phone
  - `DELETE /reservations/{reservationId}` — cancel
- **Auth:** `Customers` or `Managers`. Ownership enforced via `GSI2PK == USER#<jwt.sub>` — managers bypass ownership check.
- **Handler:** `booking_handler.py`
- **Key behaviours:**
  - `GET /reservations/my` queries `UserIndex` (`GSI2PK = USER#<sub>`) — no table scan.
  - Modifications and cancellations are blocked if `status != CONFIRMED` or the reservation start time has already passed.
  - `PUT` atomically releases old slot locks, acquires new ones (with `attribute_not_exists` on new slots), and updates the record — all in one `TransactWriteItems`. Optimistic concurrency: the update condition checks that `status`, `date`, `timeSlot`, and `tableId` haven't changed since the record was read.
  - `DELETE` atomically sets `status = CANCELLED` and deletes all `LOCK` items from `lockedSlots`, then calls `delete_reminder`.
  - EventBridge reminder is rescheduled when `date` or `timeSlot` changes.

---

### F-07 — Cognito Authentication & RBAC

- **Resources:** `TableFlowUserPool`, `CustomersGroup`, `ManagersGroup`, `PostConfirmationFunction`, `PostConfirmationRole`, `PostConfirmationCognitoPermission`
- **Handler:** `post_confirmation_handler.py`
- **What it does:**
  - Post-Confirmation Lambda trigger fires on `PostConfirmation_ConfirmSignUp` only — explicitly ignores password-reset confirmations and admin-created users via `triggerSource` check.
  - Calls `cognito-idp:AdminAddUserToGroup` to add every new self-registered user to `Customers` automatically.
  - API Gateway native JWT Authorizer forwards `sub`, `email`, `cognito:groups` to all Lambda handlers.
  - `cognito:groups` claim arrives as a string like `"[Managers Customers]"` from HTTP API v2 — both `booking_handler.py` and `admin_handler.py` parse it with `re.split` before checking membership.
  - Manager-only routes additionally enforce `Managers` in `cognito:groups` inside the Lambda (`is_manager` check).
- **IAM:** `PostConfirmationRole` scoped to `cognito-idp:AdminAddUserToGroup` on `userpool/*` only.

---

### F-08 — Manager Dashboard & Occupancy Metrics

- **Endpoint:** `GET /admin/reservations?restaurantId=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD`
- **Auth:** `Managers`
- **Handler:** `admin_handler.py → list_reservations`
- **What it does:**
  - Queries `DateIndex` (`GSI1PK = DATE#<restaurantId>#<date>`) once per day in the requested range. Max range: 92 days.
  - Returns all reservations and a per-day `occupancy` array.
  - Occupancy `percent` = `(booked table-minutes / active table-minutes) × 100`, capped at 100. Only `CONFIRMED` and `CHECKED_IN` reservations count; `CANCELLED` and `NO_SHOW` are excluded.

---

### F-09 — Table & Restaurant Config Management

- **Endpoints:** `GET /admin/tables`, `POST /admin/tables`, `PUT /admin/tables/{tableId}`, `PUT /admin/restaurant`
- **Auth:** `Managers`
- **Handler:** `admin_handler.py`
- **What it does:**
  - `GET /admin/tables` — lists all tables (including inactive), sorted by `tableNumber`.
  - `PUT /admin/restaurant` — upserts `CONFIG` item. `slotDurationMinutes` must be a positive multiple of 15. `reminderHoursBefore` must be 1–72.
  - `POST /admin/tables` — creates table with `ConditionExpression: attribute_not_exists(PK)` (409 on duplicate).
  - `PUT /admin/tables/{tableId}` — updates capacity/active status, or hard-deletes when body contains `"delete": true`.

---

### F-10 — Manager Reservation Actions

- **Endpoint:** `PATCH /admin/reservations/{reservationId}` with body `{ "action": "CHECK_IN" | "CANCEL" | "UPDATE", ... }`
- **Auth:** `Managers`
- **Handler:** `admin_handler.py → patch_reservation`
- **Actions:**
  - `CHECK_IN` — sets `status = CHECKED_IN` + `checkedInAt`. Only allowed on the day of the reservation. Deletes reminder.
  - `CANCEL` — atomically sets `status = CANCELLED` + `cancelledAt`, releases all slot locks, deletes reminder.
  - `UPDATE` — edits any of `date`, `timeSlot`, `guests`, `tableId`, `customerName`, `phone`. Atomically swaps slot locks, updates record. Cannot reschedule a `CHECKED_IN` reservation. Reschedules reminder when time changes.
- **Concurrency:** all write operations use an optimistic condition on `status`, `date`, `timeSlot`, and `tableId` — returns 409 if another write won the race.

---

### F-11 — No-Show Table Release

- **Endpoint:** `POST /admin/reservations/{reservationId}/no-show`
- **Auth:** `Managers`
- **Handler:** `admin_handler.py → mark_reservation_no_show`
- **What it does:**
  - Rejects if `status != CONFIRMED`.
  - Rejects if fewer than 15 minutes have passed since the reservation start time (`Asia/Jerusalem`).
  - `TransactWriteItems`: sets `status = NO_SHOW` + `noShowAt` (with condition on current status), deletes all slot locks.
  - Preserves reservation history while freeing the table immediately.

---

## DynamoDB Access Patterns

| Pattern | Operation | Key |
|---|---|---|
| Get restaurant config | `GetItem` | `PK=RESTAURANT#<id>`, `SK=CONFIG` |
| List all restaurants | `Scan` with filter | `SK=CONFIG`, `PK begins_with RESTAURANT#` |
| List tables for restaurant | `Query` | `PK=RESTAURANT#<id>`, `SK begins_with TABLE#` |
| Check slot lock | `Query` | `PK=LOCK#<restaurantId>#<date>#<slot>` |
| Get reservation by ID | `GetItem` | `PK=RES#<id>`, `SK=METADATA` |
| List customer's reservations | `Query` on `UserIndex` | `GSI2PK=USER#<sub>` |
| List reservations by date | `Query` on `DateIndex` | `GSI1PK=DATE#<restaurantId>#<date>` |

## Reservation Status Lifecycle

```
CONFIRMED → CHECKED_IN   (F-10 manager check-in, day of reservation only)
CONFIRMED → CANCELLED    (F-06 customer cancel before start, F-10 manager cancel)
CONFIRMED → NO_SHOW      (F-11 manager no-show, 15+ min after start)
CHECKED_IN → CANCELLED   (F-10 manager cancel)
```

## API Routes

| Method | Route | Auth | Feature |
|---|---|---|---|
| GET | `/restaurants` | Public | F-01 |
| GET | `/restaurant` | Public | F-01 |
| GET | `/availability` | Public | F-02 |
| POST | `/reservations` | Customers/Managers | F-03 |
| GET | `/reservations/my` | Customers/Managers | F-06 |
| GET | `/reservations/{id}` | Customers/Managers (owner) | F-06 |
| PUT | `/reservations/{id}` | Customers/Managers (owner) | F-06 |
| DELETE | `/reservations/{id}` | Customers/Managers (owner) | F-06 |
| GET | `/admin/reservations` | Managers | F-08 |
| GET | `/admin/tables` | Managers | F-09 |
| POST | `/admin/tables` | Managers | F-09 |
| PUT | `/admin/tables/{tableId}` | Managers | F-09 |
| PUT | `/admin/restaurant` | Managers | F-09 |
| PATCH | `/admin/reservations/{id}` | Managers | F-10 |
| POST | `/admin/reservations/{id}/no-show` | Managers | F-11 |

## Email Delivery

Emails are sent via Gmail SMTP (`smtplib.SMTP_SSL`, port 465) from `tableflow.noreply@gmail.com`. Credentials are stored in `.env` (gitignored) and passed to Lambda as `NoEcho` CloudFormation parameters (`SmtpEmail`, `SmtpAppPassword`). `email_utils.py` is the shared helper for both `notification_handler.py` and `reminder_handler.py`. Amazon SES is not used in this project.
