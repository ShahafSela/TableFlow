## 2. DynamoDB Single-Table Design (`TableFlowData`)

* **Table Name:** `TableFlowData-${EnvironmentName}`
* **Billing Mode:** `PAY_PER_REQUEST` (On-Demand)
* **Streams:** Enabled (`NEW_AND_OLD_IMAGES`)
* **Primary Key:** Composite (`PK` = Partition Key, `SK` = Sort Key)
* **Global Secondary Index 1 (`DateIndex`):** `GSI1PK` (Hash), `GSI1SK` (Range), Projection: `ALL` — used by the manager dashboard (`F-08`) to query reservations by date/slot.
* **Global Secondary Index 2 (`UserIndex`):** `GSI2PK` (Hash), `GSI2SK` (Range), Projection: `ALL` — used by authenticated customers (`F-06`) to query all of their own reservations (`GET /reservations/my`) by `userId` without a table scan.

| Entity Type | Partition Key (`PK`) | Sort Key (`SK`) | Key Attributes |
| :--- | :--- | :--- | :--- |
| **Restaurant Config** | `RESTAURANT#MAIN` | `CONFIG` | `name`, `openHour`, `closeHour`, `slotDurationMinutes`, `reminderHoursBefore` |
| **Restaurant Table** | `RESTAURANT#MAIN` | `TABLE#<tableId>` | `tableNumber`, `minSeats`, `maxSeats`, `isActive` |
| **Atomic Slot Lock** | `LOCK#<date>#<timeSlot>` | `TABLE#<tableId>` | `reservationId`, `status` (`BOOKED`), `expiresAt` |
| **Reservation Record** | `RES#<reservationId>` | `METADATA` | `customerName`, `customerEmail`, `phone`, `date`, `timeSlot`, `guests`, `tableId`, `status`, `userId` (Cognito `sub`), `scheduleName`, `createdAt`, `GSI1PK` (`DATE#<date>`), `GSI1SK` (`SLOT#<timeSlot>#RES#<reservationId>`), `GSI2PK` (`USER#<userId>`), `GSI2SK` (`DATE#<date>#RES#<reservationId>`) |

### Global Secondary Indexes (`DateIndex` & `UserIndex`)

The primary key (`PK = RES#<reservationId>`, `SK = METADATA`) is ideal for point lookups by reservation ID (`GET/PUT/DELETE /reservations/{id}`), but it cannot efficiently answer *"all reservations on a given date"* or *"all reservations of a given customer"* — those would require a full table scan. The two GSIs below provide those alternate access patterns over the same Reservation Record items, so DynamoDB maintains both indexes automatically on every write (no duplicate application-level writes). Only Reservation Records carry the GSI key attributes (the other entities do not set them, so they never appear in either index). Both indexes use `Projection: ALL`, i.e. a copy of every attribute is indexed, so a `Query` against either index returns complete reservation items without a follow-up `GetItem` — at the cost of extra storage/write capacity, an acceptable trade-off at TableFlow's scale under `PAY_PER_REQUEST`.

| Index | Partition Key (Hash) | Sort Key (Range) | Consumer |
| :--- | :--- | :--- | :--- |
| **`DateIndex` (GSI1)** | `GSI1PK = DATE#<date>` | `GSI1SK = SLOT#<timeSlot>#RES#<reservationId>` | Manager dashboard (`F-08`, `GET /admin/reservations`) |
| **`UserIndex` (GSI2)** | `GSI2PK = USER#<userId>` | `GSI2SK = DATE#<date>#RES#<reservationId>` | Customer history (`F-06`, `GET /reservations/my`) |

#### `DateIndex` — reservations by date (`F-08`)

* All reservations for one date share the partition `DATE#<date>`, so the manager dashboard queries a single partition (`GSI1PK = DATE#<date>`) instead of scanning the table.
* The sort key `SLOT#<timeSlot>#RES#<reservationId>` orders that partition chronologically by time slot (with the reservation ID as a tie-breaker/unique suffix), and also allows narrowing to one slot via `begins_with(GSI1SK, SLOT#<timeSlot>)`.
* Daily views, per-slot occupancy, and date-range scans (one `Query` per date in the range) are all served from this index.

#### `UserIndex` — reservations by customer (`F-06`)

* All reservations belonging to one customer share the partition `GSI2PK = USER#<userId>`, where `<userId>` is the Cognito `sub` claim recorded on the reservation at creation (`F-03`).
* The sort key `DATE#<date>#RES#<reservationId>` orders a customer's reservations chronologically by date, and enables date-range filtering (e.g., upcoming reservations only) with `begins_with`/`BETWEEN` on `GSI2SK`.
* `GET /reservations/my` queries `GSI2PK = USER#<jwt.sub>` — scoping the query to the caller's own partition reinforces the ownership rule below and avoids any table scan.
* Note: GSIs are **eventually consistent** — a just-created reservation may be briefly absent from index queries even though it is immediately readable by primary key.

### Identity & Ownership (`F-03`, `F-06`)

* The former `manageToken` attribute is removed. Reservation Records instead carry `userId` (the Cognito `sub` claim), set server-side from the verified JWT at creation time (`POST /reservations`, `F-03`) — never trusted from the client payload.
* Customer self-service access (`GET /reservations/my`, `GET/PUT/DELETE /reservations/{id}`, `F-06`) is granted only when `reservation.userId == jwt.sub` (for `/reservations/my`, the `UserIndex` query is scoped to `USER#<jwt.sub>` — see above).

### Concurrency Guarantee (`F-03`)
When creating a reservation, `BookingAndCapacityFunction` executes `TransactWriteItems`:
1. `Put` item `PK = LOCK#<date>#<timeSlot>`, `SK = TABLE#<tableId>` with `ConditionExpression: "attribute_not_exists(PK)"`.
2. `Put` item `PK = RES#<reservationId>`, `SK = METADATA` (including `userId` from the JWT `sub` claim and the `GSI2PK`/`GSI2SK` values derived from it).

If two requests target the same table and slot simultaneously, the second transaction fails with `TransactionCanceledException` (`ConditionalCheckFailed`) and returns HTTP `409 Conflict`.
