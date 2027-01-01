
## 3. API Contract — Amazon API Gateway HTTP API (v2)

* **API type:** Amazon API Gateway **HTTP API (v2)** (`AWS::ApiGatewayV2::Api` in CloudFormation) — not REST API. Chosen for lower latency and ~70% lower cost compared to REST API.
* **Authorization:** Native **Cognito JWT Authorizer** against the Amazon Cognito User Pool, with built-in **CORS** configuration. JWT claims (`sub`, `email`, `cognito:groups`) are forwarded natively to integrations/Lambdas.
* **Authentication model (`F-06`, `F-07`):** Both customers and managers register/login via Cognito (groups: `Customers` = default for self-registered users, `Managers` = restaurant staff/administrators). There are no anonymous `manageToken` URLs. Only `GET /restaurants`, `GET /restaurant` (`F-01`) and `GET /availability` (`F-02`) are public.

| Method | Endpoint | Auth | Feature(s) | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/restaurants` | Public | `F-01` | List all restaurants (`restaurantId`, `name`, `openHour`, `closeHour`) |
| `GET` | `/restaurant` | Public | `F-01` | Retrieve restaurant details & operating hours |
| `GET` | `/availability` | Public | `F-02` | Check available tables (`?date=YYYY-MM-DD&time=HH:MM&guests=N`; leave out `time` to get `openTimes`, every free start time that day in 15-minute steps; optional `excludeReservationId` treats that reservation's table as free, for editing) |
| `POST` | `/reservations` | Cognito (`Customers` or `Managers`) | `F-03` | Create reservation atomically & schedule reminder; `userId` taken from JWT `sub` claim |
| `GET` | `/reservations/my` | Cognito (`Customers` or `Managers`) | `F-06` | List the authenticated customer's own reservations (via `UserIndex`/`GSI2`, `GSI2PK = USER#<jwt.sub>`) |
| `GET` | `/reservations/{id}` | Cognito (`Customers` or `Managers`, owner only) | `F-06` | Get reservation details; ownership verified via `reservation.userId == jwt.sub` |
| `PUT` | `/reservations/{id}` | Cognito (`Customers` or `Managers`, owner only) | `F-06` | Modify `date`, `timeSlot`, `guests`, `tableId`, `customerName` or `phone` (send only what changes); owner or `Managers`; `409` if taken, cancelled or already started |
| `DELETE` | `/reservations/{id}` | Cognito (`Customers` or `Managers`, owner only) | `F-06` | Cancel reservation and release table lock; ownership verified via `reservation.userId == jwt.sub` |
| `GET` | `/admin/reservations` | Cognito (`Managers`) | `F-08` | List reservations & daily occupancy (`?restaurantId=...&from=YYYY-MM-DD&to=YYYY-MM-DD`, at most 92 days). Occupancy is booked table time out of active tables × opening hours, excluding `CANCELLED` and `NO_SHOW` |
| `PATCH` | `/admin/reservations/{id}` | Cognito (`Managers`) | `F-10` | Body `{"restaurantId": "...", "action": "CHECK_IN" \| "CANCEL" \| "UPDATE"}`. `CHECK_IN`: confirmed booking, on its date only. `CANCEL`: confirmed booking, also after its start time. `UPDATE`: any of `date`, `timeSlot`, `guests`, `tableId`, `customerName`, `phone`; after check-in the date and time are fixed. `409` if the table is taken or the status does not allow it |
| `GET` | `/admin/tables` | Cognito (`Managers`) | `F-09` | List all restaurant tables, including inactive ones (`?restaurantId=...`) |
| `POST` | `/admin/tables` | Cognito (`Managers`) | `F-09` | Add a new table |
| `PUT` | `/admin/tables/{tableId}` | Cognito (`Managers`) | `F-09` | Update table capacity or active status |
| `PUT` | `/admin/restaurant` | Cognito (`Managers`) | `F-09` | Update restaurant operating hours & settings |

### Authorization Notes

* **Public:** only `GET /restaurants`, `GET /restaurant` (`F-01`) and `GET /availability` (`F-02`) — visitors can browse hours and available tables before signing in to book.
* **Customer self-service (`F-03`, `F-06`):** `POST /reservations`, `GET /reservations/my`, `GET/PUT/DELETE /reservations/{id}` require a valid Cognito JWT (`Customers` or `Managers` group). For single-reservation endpoints, ownership is verified via the JWT `sub` claim (`reservation.userId == jwt.sub`); members of `Managers` may also access them. Other users get `404`. The literal `/reservations/my` route takes precedence over `/reservations/{id}`.
* **Manager (`F-07`–`F-10`):** all `/admin/*` endpoints require a valid Cognito JWT **and** membership in the `Managers` group (`cognito:groups` claim), enforced by the HTTP API's native Cognito JWT Authorizer.
