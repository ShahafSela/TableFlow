# TableFlow — Team Handoff & Project Status

> Last updated: 2026-12-30. Keep this file current whenever a feature ships or the architecture changes.

---

## 1. What Is TableFlow

A fully serverless, multi-restaurant table reservation system built on AWS (`eu-north-1`). Customers browse availability and book tables through a React frontend. Managers administer tables, view the dashboard, and handle walk-ins through an admin panel. Everything runs on Lambda + DynamoDB + API Gateway with no servers to manage.

**Golden rule: every AWS resource lives in `infra/template.yaml`. No console changes, no SAM, no CDK, no Terraform.**

---

## 2. Live Dev Environment

| Resource | Value |
|---|---|
| Stack name | `tableflow-dev` |
| Region | `eu-north-1` |
| API endpoint | `https://5s450gowf9.execute-api.eu-north-1.amazonaws.com` |
| DynamoDB table | `TableFlowData-dev` |
| Cognito User Pool | `eu-north-1_uNRIFvndU` |
| Cognito App Client | `643677lknkrtrc5lrcc471mns5` |
| Frontend (CloudFront) | `https://d3css3k3adbfse.cloudfront.net` |
| Frontend S3 bucket | `tableflow-frontend-dev-529921977864-eu-north-1` |
| Artifacts S3 bucket | `tableflow-artifacts-dev-529921977864-eu-north-1` |

Refresh `outputs.json` anytime:
```powershell
aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs" --output json | Out-File -Encoding utf8 outputs.json
```

---

## 3. Architecture

```
Browser / React (CloudFront + S3)
        │
        ▼
API Gateway HTTP API v2  ──── Cognito JWT Authorizer
        │
   ┌────┴────┐
   │         │
Booking   Admin
Lambda    Lambda
   │         │
   └────┬────┘
        │
   DynamoDB (Single Table)
        │
   DynamoDB Stream
        │
   NotificationWorker Lambda  ──►  Gmail SMTP (confirmation / change / cancel email)
        │
   EventBridge Scheduler  ──►  ReminderWorker Lambda  ──►  Gmail SMTP (pre-arrival reminder)
```

**Lambda functions:**

| Function | File | Purpose |
|---|---|---|
| `TableFlow-BookingAndCapacity-dev` | `booking_handler.py` | Public + customer routes (F-01, F-02, F-03, F-05) |
| `tableflow-admin-dev` | `admin_handler.py` | Manager-only routes (F-09, F-10, F-11) |
| `TableFlow-NotificationWorker-dev` | `notification_handler.py` | DynamoDB Stream → Gmail SMTP emails (F-04) |
| `TableFlow-ReminderWorker-dev` | `reminder_handler.py` | EventBridge Scheduler → Gmail SMTP reminder (F-05) |

---

## 4. Authentication & Users

All users authenticate through **Amazon Cognito**. There are no anonymous tokens or magic links.

**Groups:**
- `Customers` — default for self-registered users. Access: `POST /reservations`, `GET /reservations/my`, `GET/PUT/DELETE /reservations/{id}`.
- `Managers` — restaurant staff. Access: everything Customers can do, plus all `/admin/*` routes.

**Public routes (no token required):** `GET /restaurant`, `GET /availability`.

### Test Users (dev environment)

Test user credentials are stored **only** in `test-users.txt` (gitignored — never commit credentials or passwords to tracked files).

| Email | Group |
|---|---|
| `test@tableflow.com` | Customers |
| `admin_tests@tableflow.com` | Managers |
| `omer.efe1320@gmail.com` | Managers |
| `shachaf_.sela@ruppin365.net` | Managers |

**How tests get these credentials:** `scripts/test_booking.py` first checks the environment variables (`TEST_CUSTOMER_EMAIL` / `TEST_CUSTOMER_PASSWORD`, `TEST_MANAGER_EMAIL` / `TEST_MANAGER_PASSWORD`). If they are not set, it automatically reads the first `Customers` and first `Managers` entries (Email/Password/Group) from `test-users.txt` — so a plain `python scripts/test_booking.py` works with no manual env setup. To override (e.g. in CI), set the env vars.

Get a JWT for manual local testing:
```python
import os
import boto3

cognito = boto3.client("cognito-idp", region_name="eu-north-1")
result = cognito.initiate_auth(
    ClientId=os.environ["COGNITO_CLIENT_ID"],
    AuthFlow="USER_PASSWORD_AUTH",
    AuthParameters={
        "USERNAME": os.environ["TEST_CUSTOMER_EMAIL"],
        "PASSWORD": os.environ["TEST_CUSTOMER_PASSWORD"],
    },
)
token = result["AuthenticationResult"]["IdToken"]
```

---

## 5. Feature Status

| ID | Feature | Status | Handler |
|---|---|---|---|
| F-01 | GET /restaurant — public restaurant details | ✅ Done & tested | `booking_handler.py` |
| F-02 | GET /availability — real-time table availability + alternative slots | ✅ Done & tested | `booking_handler.py` |
| F-03 | POST /reservations — atomic booking (TransactWriteItems) | ✅ Done & tested | `booking_handler.py` |
| F-04 | Email confirmation via DynamoDB Streams + Gmail SMTP | ✅ Done & live-tested | `notification_handler.py` |
| F-05 | Pre-arrival reminder via EventBridge Scheduler + Gmail SMTP | ✅ Done & live-tested | `reminder_handler.py` |
| F-06 | Customer self-service: view / modify / cancel own reservations | ✅ Done & live-tested | `booking_handler.py` |
| F-07 | Cognito RBAC (Customers + Managers groups) | ✅ Done & tested | Cognito + API GW |
| F-08 | Manager dashboard — GET /admin/reservations via DateIndex | ✅ Done & live-tested | `admin_handler.py` |
| F-09 | Table & restaurant config management (admin) | ✅ Done | `admin_handler.py` |
| F-10 | Manager check-in / update / cancel — PATCH /admin/reservations/{id} | ✅ Done & live-tested | `admin_handler.py` |
| F-11 | No-show release (15-min grace period, atomic lock release) | ✅ Done | `admin_handler.py` |

F-06, F-08 and F-10 are deployed to dev, were tested manually on 2026-12-30 (frontend run locally) and run fine. Deploy with the updated scripts: the booking and admin zips must include `reservation_utils.py`.

---

## 6. DynamoDB Schema

**Table:** `TableFlowData-dev` — single-table design, `PAY_PER_REQUEST`, Streams `NEW_AND_OLD_IMAGES`.

| Entity | PK | SK | Notes |
|---|---|---|---|
| Restaurant config | `RESTAURANT#<restaurantId>` | `CONFIG` | `name`, `openHour`, `closeHour`, `slotDurationMinutes`, `reminderHoursBefore` |
| Table | `RESTAURANT#<restaurantId>` | `TABLE#<tableId>` | `tableNumber`, `minSeats`, `maxSeats`, `isActive` |
| Slot lock | `LOCK#<restaurantId>#<date>#<HH:MM>` | `TABLE#<tableId>` | One item per 15-min block per table |
| Reservation | `RES#<reservationId>` | `METADATA` | Full details — see below |

**Reservation fields:** `restaurantId`, `tableId`, `date`, `timeSlot`, `guests`, `customerName`, `customerEmail` (from JWT, never client body), `phone`, `userId` (Cognito `sub` from JWT), `status` (`CONFIRMED` / `CANCELLED` / `NO_SHOW`), `lockedSlots` (list of HH:MM strings), `scheduleName` (EventBridge schedule name for deletion on cancel), `GSI1PK/SK`, `GSI2PK/SK`.

**GSIs:**

| Index | Hash key | Range key | Used by |
|---|---|---|---|
| `DateIndex` (GSI1) | `DATE#<restaurantId>#<date>` | `SLOT#<timeSlot>#RES#<id>` | F-08 manager dashboard |
| `UserIndex` (GSI2) | `USER#<userId>` | `DATE#<date>#RES#<id>` | F-06 customer reservation history |

---

## 7. Atomic Double-Booking Prevention (F-03)

A single reservation holds **6 slot locks** (one per 15-minute block across a 90-minute window). `create_reservation` calls `TransactWriteItems` writing all 6 `LOCK` items plus the `RES` item in one atomic operation. Each `LOCK` Put carries `ConditionExpression: attribute_not_exists(PK)`. If any slot is already taken, the entire transaction fails → `409 Conflict`. This was **live-tested** and confirmed working (see Section 8).

---

## 7a. Alternative Slot Suggestions (F-02)

When `GET /availability` returns zero available tables for the requested time, `get_availability` now automatically calls `find_alternative_slots` and returns up to **4 nearby time slots** where at least one matching table is free.

**How it works:**
- Scans a ±120-minute window around the requested time in 15-minute increments.
- Each candidate time is validated against opening hours and the past-time rule before checking locks.
- Lock results are cached per slot within the request to avoid duplicate DynamoDB queries.
- Results are sorted by closest distance to the requested time, with earlier slots preferred as a tie-breaker.
- Only triggered when `availableTables` is empty **and** at least one table matches the guest count (i.e. the restaurant has capacity in principle — it's just this slot that's full).

**Response shape:**
```json
{
  "restaurantId": "MAIN",
  "date": "2026-12-23",
  "time": "20:00",
  "guests": 2,
  "availableTables": [],
  "alternatives": [
    { "timeSlot": "19:45", "availableTables": [...] },
    { "timeSlot": "20:15", "availableTables": [...] },
    { "timeSlot": "19:30", "availableTables": [...] },
    { "timeSlot": "20:30", "availableTables": [...] }
  ]
}
```

`alternatives` is always present in the response (empty array when the requested time has available tables, or when no nearby alternatives exist).

**Frontend note:** when `availableTables` is empty and `alternatives` is non-empty, show the alternatives as clickable suggestions. Each item in `alternatives` has the same structure as a normal availability result — `timeSlot` + `availableTables` list.

---

## 8. Tests Run

### 8a. Unit Tests (mocked SMTP)

Test file: `tests/test_email_notifications.py`. No AWS credentials needed — all SMTP and DynamoDB calls are mocked.

```powershell
cd C:\Users\shach\DEV\TableFlow
python -m pytest tests/test_email_notifications.py -v
```

**Last run: 2026-12-27 — 30/30 passed.**

| Class | Tests | Coverage |
|---|---|---|
| `TestSendEmail` | 5 | Connects to `smtp.gmail.com:465`, logs in with correct credentials, sets `From`/`Reply-To`/`To`/`Subject` headers, sends UTF-8 body |
| `TestClassify` | 8 | `INSERT` → confirmed, `MODIFY` to CANCELLED → cancelled, `MODIFY` on date/timeSlot/guests/tableId → updated, irrelevant change → None, REMOVE → None |
| `TestProcessRecord` | 9 | Sends for all 3 event types, skips when `customerEmail` missing, skips non-`RES#` PKs, correct recipient address, body contains reservationId and restaurant name, SMTP error surfaces as `batchItemFailure` |
| `TestReminderHandler` | 8 | Sends for CONFIRMED, skips CANCELLED, skips missing reservation, skips missing email, correct recipient, body contains date/time/frontend URL |

### 8b. API Integration Tests

Test script: `scripts/test_booking.py`. Runs against the live dev API, obtains fresh JWTs automatically.

```powershell
cd C:\Users\shach\DEV\TableFlow
python scripts/test_booking.py
```

**Last run: 2026-12-26 — 15/15 passed.**

| ID | Test | Result |
|---|---|---|
| F01-01 | GET /restaurant returns 200 and restaurant name | ✅ PASS |
| F01-02 | GET /restaurant with unknown restaurantId returns 404 | ✅ PASS |
| F02-01 | GET /availability returns availableTables list | ✅ PASS |
| F02-02 | GET /availability with missing params returns 400 | ✅ PASS |
| F02-03 | GET /availability with guests=-1 returns 400 | ✅ PASS |
| F02-04 | GET /availability with past date returns 400 | ✅ PASS |
| F03-01 | POST /reservations without token returns 401 | ✅ PASS |
| F03-02 | POST /reservations with missing body fields returns 400 | ✅ PASS |
| F03-03 | POST /reservations with guests="abc" returns 400 | ✅ PASS |
| F03-04 | POST /reservations with non-existent tableId returns 404 | ✅ PASS |
| F03-05 | POST /reservations with guests exceeding table capacity returns 400 | ✅ PASS |
| F03-06 | POST /reservations valid booking returns 201 with reservationId | ✅ PASS |
| F03-07 | POST /reservations same table+slot (double booking) returns 409 | ✅ PASS |
| F03-08 | POST /reservations with past date returns 400 | ✅ PASS |
| F03-09 | POST /reservations with manager JWT accepted returns 201 | ✅ PASS |

### 8c. Email End-to-End Tests (live delivery)

Test script: `scripts/test_email_e2e.py`. Creates a real booking, waits for the stream, checks CloudWatch logs, invokes ReminderWorker directly, then cleans up.

```powershell
cd C:\Users\shach\DEV\TableFlow
python scripts/test_email_e2e.py
```

**Last run: 2026-12-27 — confirmed working.**

| ID | Test | Result |
|---|---|---|
| E2E-01 | POST /reservations with `shachaf_.sela@ruppin365.net` JWT returns 201 | ✅ PASS |
| E2E-02a | NotificationWorker CloudWatch logs — no SMTP/auth errors | ✅ PASS |
| E2E-02b | NotificationWorker — no `batchItemFailures` | ✅ PASS |
| E2E-03 | ReminderWorker direct invoke — no function error | ✅ PASS |
| E2E-03b | ReminderWorker CloudWatch logs — no SMTP errors | ✅ PASS |
| E2E-04 | Test reservation and slot locks cleaned up from DynamoDB | ✅ PASS |
| **Inbox** | Confirmation email received at `shachaf_.sela@ruppin365.net` | ✅ Confirmed by recipient |

---

## 9. Known Issues & Technical Debt

| # | Severity | Description |
|---|---|---|
| 1 | 🟡 | `reservation_id` uses only 8 chars of a UUID (`[:8]`). Collision risk under load. Should use full UUID or add `attribute_not_exists(PK)` to the RES Put in the transaction. |
| 2 | 🟡 | `GET /availability` queries each of the 6 lock slots with a separate `Query` call (up to 6 round trips). Can be batched or parallelised if latency becomes an issue. |
| 3 | 🟡 | No integration tests exist yet for the admin routes (F-09, F-10, F-11). Unit tests for F-07, F-08, F-10 and listing tables are in `backend/tests/` (`pip install -r backend/requirements-dev.txt`, then `python -m unittest discover -s backend/tests`). |
| 4 | 🟡 | Gmail App Password (`SMTP_APP_PASSWORD`) is stored in `.env` locally and as a CloudFormation `NoEcho` parameter. It is never committed, but rotating it requires a redeploy with the new password. Consider moving to AWS Secrets Manager for production. |

---

## 10. How to Deploy

```powershell
# .env in the project root is loaded automatically — ensure it contains:
# SMTP_EMAIL=tableflow.noreply@gmail.com
# SMTP_APP_PASSWORD=<16-char Gmail App Password>

cd C:\Users\shach\DEV\TableFlow
.\scripts\deploy.ps1
```

The script:
1. Auto-loads `.env` from the project root (does not overwrite session vars already set).
2. Requires `SMTP_EMAIL` and `SMTP_APP_PASSWORD` — exits with an error if either is missing.
3. Packages all 5 Lambda zips using Python's `zipfile` (avoids PowerShell `Compress-Archive` caching bugs).
4. Uploads them to S3 with timestamped keys so CloudFormation always detects the change.
5. Runs `cloudformation deploy` with `CAPABILITY_NAMED_IAM`, passing `SmtpEmail` and `SmtpAppPassword` as `NoEcho` parameters.
6. Prints the stack outputs table and refreshes `outputs.json`.

**macOS/Linux:** `scripts/deploy_MAC_OS.sh` does the same steps (needs `aws`, `zip` and `python3`):

```bash
scripts/deploy_MAC_OS.sh               # deploy
scripts/deploy_MAC_OS.sh --changeset   # upload and create a change set only, nothing is executed
```

**First deploy into a new account:** when the stack does not exist (or is in `REVIEW_IN_PROGRESS`), both scripts first create it from `infra/bootstrap.yaml` (the artifacts bucket only), then update it with `infra/template.yaml`. With `--changeset` on a new account nothing is uploaded, so that change set must not be executed.

### Infra bugs fixed (2026-12-26)

Three `UPDATE_FAILED` errors were found and resolved during a deploy attempt. Document here so they are not reintroduced:

| Resource | Bug | Fix |
|---|---|---|
| `NotificationStreamMapping` | `DeadLetterConfig` is not a valid property on `AWS::Lambda::EventSourceMapping` for DynamoDB stream sources | Replaced with `DestinationConfig.OnFailure.Destination` |
| `NotificationWorkerRole` | `ses:SendEmail` IAM action only accepts `identity/*` as a resource; including a `configuration-set/*` ARN in the same `Resource` list causes IAM to reject it as a prohibited field | Removed the config-set ARN — config set name is passed at call time, not enforced via IAM resource |
| `ReminderWorkerRole` | Same SES resource list issue as above | Same fix |

---

## 11. Work Method

- **IaC first:** every resource is defined in `infra/template.yaml` before it is used. No manual console changes.
- **Feature traceability:** every Lambda handler and helper function carries a `# Implements: F-XX` comment at the top.
- **Least-privilege IAM:** each Lambda has its own dedicated role scoped to exactly what it needs.
- **Input validation at the Lambda boundary:** the API Gateway JWT authorizer handles authentication; the Lambda handler validates all payload fields, types, and business rules. The frontend is not a trust boundary.
- **Atomic writes:** all booking creation and lock-release operations use `TransactWriteItems` — never individual `PutItem`/`DeleteItem` calls.
- **Email always from JWT:** `customerEmail` is taken from the Cognito `email` claim, never from the client request body, to prevent spoofing.
- **Gmail SMTP for transactional email:** `email_utils.py` sends via `smtplib.SMTP_SSL("smtp.gmail.com", 465)` using a Gmail App Password stored in `.env` (gitignored) and passed to Lambda as `NoEcho` CloudFormation parameters. Never store the App Password in code or commit it.
- **Test before merge:** run `python -m pytest tests/test_email_notifications.py -v` (unit, no credentials needed) and `python scripts/test_booking.py` (API integration) before pushing backend changes.
- **gitignored secrets:** `test-users.txt`, `outputs.json`, `.env.local`, `*.zip` are all gitignored. Never commit credentials.

---

## 12. Repository Structure

```
TableFlow/
├── backend/
│   ├── booking_handler.py      # F-01, F-02, F-03, F-05
│   ├── admin_handler.py        # F-07, F-08, F-09, F-10, F-11
│   ├── reservation_utils.py    # Shared slot, lock and reminder logic (booking + admin Lambdas)
│   ├── notification_handler.py # F-04
│   ├── email_utils.py          # Shared Gmail SMTP helpers (F-04, F-05)
│   └── reminder_handler.py     # F-05
├── infra/
│   └── template.yaml           # Single source of truth for all AWS resources
├── scripts/
│   ├── deploy.ps1              # Windows deploy script (auto-loads .env)
│   ├── deploy_MAC_OS.sh        # macOS/Linux deploy script
│   ├── test_booking.py         # API integration test suite (F-01–F-03, F-07)
│   ├── test_email_e2e.py       # Live email end-to-end tests (F-04, F-05)
│   ├── seed_data.py            # Seeds RESTAURANT#MAIN + 6 tables into DynamoDB
│   └── insert_restaurants.py   # Multi-restaurant seed helper
├── tests/
│   └── test_email_notifications.py  # Unit tests — mocked SMTP (30 tests, F-04, F-05)
├── docs/
│   ├── API.md                  # Full API contract
│   ├── DB.md                   # DynamoDB schema deep-dive
│   └── features.md             # Feature specs F-01 through F-10
├── OVERVIEW.md                 # ← You are here
├── AGENTS.md                   # Engineering standards & architecture rules
├── outputs.json                # Live stack outputs (gitignored)
└── test-users.txt              # Test user credentials (gitignored)
```
