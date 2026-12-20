# TableFlow — Team Handoff & Context (`HANDOFF.md` / `CLAUDE.md`)

## 1. Project Overview
**TableFlow** is a serverless, multi-restaurant table reservation system built on AWS.
- **Region:** `eu-north-1`
- **Stack Name:** `tableflow-dev`
- **IaC:** Pure AWS CloudFormation (`infra/template.yaml`) — **DO NOT** introduce SAM, CDK, or Terraform.
- **Auth:** Amazon Cognito User Pool (`Customers` & `Managers` groups).
- **Database:** Single-Table DynamoDB (`TableFlowData-dev`) with GSIs (`DateIndex`, `UserIndex`).
- **Backend:** Two separate Python 3.12 AWS Lambda functions behind HTTP API Gateway (v2):
  1. `BookingAndCapacityFunction` (`backend/booking_handler.py`) — Public & Customer booking routes.
  2. `AdminLambdaFunction` (`backend/admin_handler.py`) — Manager-only admin routes.
- **Frontend Hosting:** Private S3 bucket + CloudFront (OAC) configured for SPA routing.

## 2. Live Dev Environment Outputs
Retrieve the latest outputs anytime via:
```powershell
aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs" --output table
```
To save them locally to `outputs.json`:
```powershell
aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs" --output json | Out-File -FilePath outputs.json -Encoding utf8
```
Current core values:
- **`ApiEndpoint`:** `https://5s450gowf9.execute-api.eu-north-1.amazonaws.com`
- **`TableName`:** `TableFlowData-dev`
- **`UserPoolId` / `UserPoolClientId` / `FrontendUrl` / `FrontendBucketName`:** Retrieve from the stack outputs command above (safe to place in local `.env.local` for Vite/React).

## 3. What Is Already Implemented & Verified

### Infrastructure (`infra/template.yaml`)
- `TableFlowData` (DynamoDB, `PAY_PER_REQUEST`, Streams enabled, `DateIndex` & `UserIndex` GSIs).
- `TableFlowUserPool`, `TableFlowUserPoolClient` (no secret, `USER_PASSWORD_AUTH`, `USER_SRP_AUTH`, `ALLOW_REFRESH_TOKEN_AUTH`), `CustomersGroup`, `ManagersGroup`.
- `LambdaArtifactsBucket` (private S3 for Lambda zip packages).
- `BookingLambdaRole` (Least Privilege IAM for CloudWatch Logs + DynamoDB table & GSIs; currently shared by both Lambdas).
- `BookingAndCapacityFunction` (`backend/booking_handler.py`, Python 3.12, `LambdaCodeKey`).
- **`AdminLambdaFunction` (`backend/admin_handler.py`, Python 3.12, `AdminLambdaCodeKey`)** + `AdminLambdaIntegration` + `AdminLambdaApiPermission`.
- `TableFlowHttpApi` (HTTP API v2, CORS `*`, `CognitoJwtAuthorizer`).
- `FrontendBucket`, `FrontendOAC`, `FrontendDistribution`, `FrontendBucketPolicy` (SPA hosting via S3 + CloudFront).

### Booking Backend (`backend/booking_handler.py`)
- **Multi-Restaurant Support:** All queries and locks are scoped by `restaurantId` (normalized to uppercase via `normalize_restaurant_id`, defaulting to `MAIN` if omitted).
- **Time & Window Validation (`Asia/Jerusalem` timezone):**
  - `validate_booking_time` ensures 15-minute increments (`20:00`, `20:15`, `20:30`, etc.), prevents booking in the past, and ensures the full reservation duration fits inside `openHour`–`closeHour`.
  - `get_interval_slots` splits the reservation window (default `90` min) into **six 15-minute slots** (e.g., `20:00` → `["20:00", "20:15", "20:30", "20:45", "21:00", "21:15"]`).
- **Endpoints:**
  - `GET /restaurant?restaurantId=<id>` (`F-01`, Public) — Reads `PK="RESTAURANT#<id>"`, `SK="CONFIG"`.
  - `GET /availability?restaurantId=<id>&date=YYYY-MM-DD&time=HH:MM&guests=N` (`F-02`, Public) — Fetches active tables (`isActive != False`) matching guest count, queries `LOCK#<restaurantId>#<date>#<slot>` across **all 6 interval slots**, and excludes any table locked in even one slot.
  - `POST /reservations` (`F-03`, JWT Auth) — Uses `transact_write_items` to atomically lock **all 6 slots** (`LOCK#<restaurantId>#<date>#<slot>` / `TABLE#<tableId>` with `attribute_not_exists(PK)`) and write `RES#<id>` (`METADATA`, including `restaurantId` and `lockedSlots` array for safe unlock/cancellation). Returns `409 Conflict` if any overlapping slot is already booked on the same table, while keeping other tables free.

### Admin Backend (`backend/admin_handler.py` — Dedicated Lambda)
- **Centralized RBAC Guard (`is_manager`):** Every request in `lambda_handler` checks that `cognito:groups` in the JWT claims contains `"Managers"`; otherwise returns `403 Forbidden`. All `/admin/*` routes also require `CognitoJwtAuthorizer` at the API Gateway level.
- **Endpoints:**
  - `PUT /admin/restaurant` (`F-09`, Managers) — Creates/updates `RESTAURANT#<restaurantId>` / `CONFIG` (`name`, `openHour`, `closeHour`, `slotDurationMinutes` multiple of 15).
  - `POST /admin/tables` (`F-09`, Managers) — Creates a new table (`TABLE#<tableId>`) with `attribute_not_exists(PK)` (`409` if already exists).
  - `PUT /admin/tables/{tableId}` (`F-09`, Managers) — Updates table details, supports soft deactivation (`"isActive": false`), **or permanently deletes an existing table** when body contains `{"restaurantId": "...", "delete": true}` (`attribute_exists(PK)`, returns `404` if not found).
  - `POST /admin/reservations/{reservationId}/no-show` (**`F-11` — No-Show Release**, Managers) — Marks a `CONFIRMED` reservation as `NO_SHOW` (only after **15 minutes** have passed since the reservation start time in `Asia/Jerusalem`) and atomically deletes all its `LOCK#<restaurantId>#<date>#<slot>` items in a single `transact_write_items` call (`ConditionExpression: #s = :confirmed`), immediately freeing the table for other customers while preserving reservation history.

### Deployment & Scripts
- **`scripts/deploy.ps1` (Windows):** Zips both `backend/booking_handler.py` and `backend/admin_handler.py` with timestamped keys, uploads both to `LambdaArtifactsBucket`, deploys CloudFormation passing `LambdaCodeKey` and `AdminLambdaCodeKey`, and prints stack outputs.
- **`scripts/deploy.sh` (macOS/Linux):** Bash equivalent of `deploy.ps1` (make executable with `chmod +x scripts/deploy.sh`).
- **`scripts/seed_data.py`:** Seeds `RESTAURANT#MAIN` (`CONFIG`) and 6 tables (`TABLE#1`–`TABLE#6`). Consider adding a second restaurant (e.g., `RESTAURANT#TLV`) when testing multi-restaurant isolation.

## 4. DynamoDB Single-Table Schema (Updated for Multi-Restaurant)
| Entity | `PK` | `SK` | `GSI1PK` (`DateIndex`) | `GSI1SK` | `GSI2PK` (`UserIndex`) | `GSI2SK` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Restaurant Config | `RESTAURANT#<restaurantId>` | `CONFIG` | — | — | — | — |
| Table | `RESTAURANT#<restaurantId>` | `TABLE#<tableId>` | — | — | — | — |
| Slot Lock (15-min block) | `LOCK#<restaurantId>#<YYYY-MM-DD>#<HH:MM>` | `TABLE#<tableId>` | — | — | — | — |
| Reservation | `RES#<id>` | `METADATA` | `DATE#<restaurantId>#<date>` | `SLOT#<timeSlot>#RES#<id>` | `USER#<cognito_sub>` | `DATE#<date>#RES#<id>` |

**Important Reservation Fields:** `restaurantId`, `tableId`, `date`, `timeSlot`, `guests`, `customerName`, `phone`, `status` (`CONFIRMED` / `NO_SHOW` / `CANCELLED`), `lockedSlots` (list of 15-min slot strings), `noShowAt` (optional ISO timestamp set by `F-11`).

## 5. How Team Members Should Continue

### Teammate B — Backend (User Area, Dashboard & Notifications)
- **Customer endpoints** (in `backend/booking_handler.py`):
  - `GET /reservations/me` using `UserIndex` (`GSI2PK = USER#<sub_from_jwt>`).
  - `DELETE /reservations/{id}` — atomically set `status = CANCELLED` and delete all items in `lockedSlots` using `LOCK#<restaurantId>#<date>#<slot>` (same pattern as `mark_reservation_no_show` in `admin_handler.py`).
- **Admin dashboard** (in `backend/admin_handler.py`):
  - `GET /admin/reservations?restaurantId=<id>&date=<YYYY-MM-DD>` (`F-08`) using `DateIndex` (`GSI1PK = DATE#<restaurantId>#<date>`).
- **Notifications/reminders (`F-04`, `F-05`):** Triggered via DynamoDB Streams / EventBridge.
- **Rules:**
  - Keep pure CloudFormation in `infra/template.yaml`.
  - Always use Least Privilege IAM permissions.
  - Deploy with `.\scripts\deploy.ps1` (Windows) or `./scripts/deploy.sh` (Mac).
  - **Remember:** `outputs.json`, `.env.outputs`, and `.env.local` are gitignored — do not commit them.

### Teammate C — Frontend (React + Vite)
- Connect to the live backend using `.env.local`:
  - `VITE_API_URL=<ApiEndpoint>`
  - `VITE_USER_POOL_ID=<UserPoolId>`
  - `VITE_USER_POOL_CLIENT_ID=<UserPoolClientId>`
- **Customer Flow:**
  1. Pass `restaurantId` (e.g., `MAIN`) to `GET /restaurant` and `GET /availability`, and include it in `POST /reservations`.
  2. Offer time selection in **15-minute increments** (`18:00`, `18:15`, `18:30`, etc.) within restaurant opening hours.
  3. Cognito Sign-up / Sign-in (`F-07`) and send `Authorization: Bearer <IdToken>` on authenticated routes.
- **Admin Panel Flow (`Managers` group):**
  1. Restaurant settings form (`PUT /admin/restaurant`).
  2. Table management (`POST /admin/tables`, `PUT /admin/tables/{tableId}` — toggle `isActive: false` to disable, or send `{"restaurantId": "...", "delete": true}` to delete).
  3. **"No-Show (Release Table)" button (`F-11`)** next to `CONFIRMED` reservations after 15 minutes past start time (`POST /admin/reservations/{reservationId}/no-show`).
- **Frontend Deployment:**
  1. Run `npm run build` (outputs to `dist/`).
  2. Run `aws s3 sync dist/ s3://<FrontendBucketName> --delete`.