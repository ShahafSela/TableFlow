# TableFlow Project Rules & Feature Mapping

## Mandatory Code Rules
1. **Infrastructure as Code:** Every AWS resource MUST be defined in `infra/template.yaml` using pure AWS CloudFormation. Never make manual console changes without updating the template.
2. **Feature Traceability Comments:** Every function, Lambda handler, and major frontend component MUST include a comment at the top referencing the exact Feature ID(s) it implements (e.g., `# Implements: F-02, F-03`).
3. **Input Validation:** Validate all incoming API payloads, query parameters, dates, and guest counts before touching DynamoDB.
4. **Unified Authentication (Amazon Cognito, `F-06`/`F-07`):** Both customers and managers MUST register/login via the Amazon Cognito User Pool — never issue anonymous `manageToken` URLs. Groups: `Customers` (default for self-registered users) and `Managers` (staff/administrators). Customer endpoints (`POST /reservations`, `GET /reservations/my`, `PUT/DELETE /reservations/{id}`) require a valid JWT (`Customers` or `Managers`) and ownership verified via `reservation.userId == jwt.sub`; `/admin/*` endpoints additionally require the `Managers` group (`cognito:groups`). Only `GET /restaurant` (`F-01`) and `GET /availability` (`F-02`) are public.
5. **API Gateway — HTTP API v2:** The API MUST be an Amazon API Gateway HTTP API (`AWS::ApiGatewayV2::Api`) with the native Cognito JWT Authorizer and built-in CORS — not a REST API — relying on native JWT claim forwarding (`sub`, `email`, `cognito:groups`).
6. **DynamoDB Identity & Indexes:** Reservation (`RES#<reservationId>`/`METADATA`) records MUST store `userId` (Cognito `sub`, taken from the JWT — never the client payload) instead of `manageToken`. Query a customer's own reservations via `UserIndex` (`GSI2PK = USER#<userId>`, `GSI2SK = DATE#<date>#RES#<reservationId>`, Projection: `ALL`); use `DateIndex` (`GSI1PK = DATE#<date>`, `GSI1SK = SLOT#<timeSlot>#RES#<reservationId>`) for the manager dashboard (`F-08`). Never table-scan for per-user queries.

## Feature ID Reference (`F-01` to `F-10`)
- **F-01**: Get restaurant details & operating hours (`GET /restaurant`) — public
- **F-02**: Check real-time table availability (`GET /availability`) — public
- **F-03**: Create atomic reservation via DynamoDB TransactWriteItems (`POST /reservations`) — authenticated customer (`Customers`/`Managers`, `userId` from JWT `sub`)
- **F-04**: Send immediate email confirmation via DynamoDB Streams + SES (`NotificationWorker`) — directs customer to sign in; no `manageToken` link
- **F-05**: Schedule pre-arrival reminder via EventBridge Scheduler (`ReminderWorker`)
- **F-06**: Authenticated customer view own reservations (`GET /reservations/my` via `UserIndex`), modify, or cancel reservation (`GET/PUT/DELETE /reservations/{id}`) — Cognito JWT required, ownership via `reservation.userId == jwt.sub`
- **F-07**: Unified Cognito authentication & RBAC — customers (`Customers` group, default) and managers (`Managers` group, required for `/admin/*` via `cognito:groups`)
- **F-08**: Manager dashboard & weekly occupancy metrics (`GET /admin/reservations`, via `DateIndex`)
- **F-09**: Manage restaurant tables & operating hours (`GET/POST/PUT /admin/tables`)
- **F-10**: Manual manager check-in, update, or cancellation (`PATCH /admin/reservations/{id}`)
