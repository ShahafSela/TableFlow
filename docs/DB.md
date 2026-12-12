## 2. DynamoDB Single-Table Design (`TableFlowData`)

* **Table Name:** `TableFlowData-${EnvironmentName}`
* **Billing Mode:** `PAY_PER_REQUEST` (On-Demand)
* **Streams:** Enabled (`NEW_AND_OLD_IMAGES`)
* **Primary Key:** Composite (`PK` = Partition Key, `SK` = Sort Key)
* **Global Secondary Index (`DateIndex`):** `GSI1PK` (Hash), `GSI1SK` (Range), Projection: `ALL`

| Entity Type | Partition Key (`PK`) | Sort Key (`SK`) | Key Attributes |
| :--- | :--- | :--- | :--- |
| **Restaurant Config** | `RESTAURANT#MAIN` | `CONFIG` | `name`, `openHour`, `closeHour`, `slotDurationMinutes`, `reminderHoursBefore` |
| **Restaurant Table** | `RESTAURANT#MAIN` | `TABLE#<tableId>` | `tableNumber`, `minSeats`, `maxSeats`, `isActive` |
| **Atomic Slot Lock** | `LOCK#<date>#<timeSlot>` | `TABLE#<tableId>` | `reservationId`, `status` (`BOOKED`), `expiresAt` |
| **Reservation Record** | `RES#<reservationId>` | `METADATA` | `customerName`, `customerEmail`, `phone`, `date`, `timeSlot`, `guests`, `tableId`, `status`, `manageToken`, `scheduleName`, `createdAt`, `GSI1PK` (`DATE#<date>`), `GSI1SK` (`SLOT#<timeSlot>#RES#<reservationId>`) |

### Concurrency Guarantee (`F-03`)
When creating a reservation, `BookingAndCapacityFunction` executes `TransactWriteItems`:
1. `Put` item `PK = LOCK#<date>#<timeSlot>`, `SK = TABLE#<tableId>` with `ConditionExpression: "attribute_not_exists(PK)"`.
2. `Put` item `PK = RES#<reservationId>`, `SK = METADATA`.

If two requests target the same table and slot simultaneously, the second transaction fails with `TransactionCanceledException` (`ConditionalCheckFailed`) and returns HTTP `409 Conflict`.