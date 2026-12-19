# TableFlow — Team Handoff & Context (`HANDOFF.md` / `CLAUDE.md`)

## 1. Project Overview
**TableFlow** is a serverless restaurant table reservation system built on AWS.
- **Region:** `eu-north-1`
- **Stack Name:** `tableflow-dev`
- **IaC:** Pure AWS CloudFormation (`infra/template.yaml`) — **DO NOT** introduce SAM, CDK, or Terraform.
- **Auth:** Amazon Cognito User Pool (`Customers` & `Managers` groups).
- **Database:** Single-Table DynamoDB (`TableFlowData-dev`) with GSIs (`DateIndex`, `UserIndex`).
- **Backend:** Python 3.12 AWS Lambda behind HTTP API Gateway (v2).
- **Frontend Hosting:** Private S3 bucket + CloudFront (OAC) configured for SPA routing.

## 2. Live Dev Environment Outputs
Retrieve the latest outputs anytime via:
```powershell
aws cloudformation describe-stacks --stack-name tableflow-dev --query "Stacks[0].Outputs" --output table
```
Current core values:
- **`ApiEndpoint`:** `https://5s450gowf9.execute-api.eu-north-1.amazonaws.com`
- **`TableName`:** `TableFlowData-dev`
- **`UserPoolId` / `UserPoolClientId` / `FrontendUrl` / `FrontendBucketName`:** Retrieve from the stack outputs command above (safe to place in local `.env` for Vite/React).

## 3. What Is Already Implemented & Verified (Core Vertical Slice)
- **Infrastructure (`infra/template.yaml`):**
  - `TableFlowData` (DynamoDB, `PAY_PER_REQUEST`, Streams enabled, `DateIndex` & `UserIndex` GSIs).
  - `TableFlowUserPool`, `TableFlowUserPoolClient` (no secret, `USER_PASSWORD_AUTH` & `USER_SRP_AUTH` enabled), `CustomersGroup`, `ManagersGroup`.
  - `LambdaArtifactsBucket` (private S3 for Lambda zip packages).
  - `BookingLambdaRole` (Least Privilege IAM for CloudWatch Logs + DynamoDB table & GSIs).
  - `BookingAndCapacityFunction` (Python 3.12, `backend/booking_handler.py`).
  - `TableFlowHttpApi` (HTTP API v2, CORS `*`, `CognitoJwtAuthorizer`).
  - `FrontendBucket`, `FrontendOAC`, `FrontendDistribution`, `FrontendBucketPolicy` (SPA hosting via S3 + CloudFront).
- **Backend (`backend/booking_handler.py`):**
  - `GET /restaurant` (`F-01`, Public) — Reads `PK="RESTAURANT#MAIN"`, `SK="CONFIG"`.
  - `GET /availability` (`F-02`, Public) — Validates `date`, `time`, `guests`; queries `TABLE#` items and excludes `LOCK#<date>#<time>` items.
  - `POST /reservations` (`F-03`, JWT Auth) — Uses `transact_write_items` to atomically write `LOCK#<date>#<timeSlot>` (`attribute_not_exists(PK)`) and `RES#<id>` (`METADATA` + `GSI1PK`/`GSI2PK`). Returns `409 Conflict` on double booking.
- **Scripts:**
  - `scripts/deploy.ps1` — Zips Lambda with a timestamped key, uploads to `LambdaArtifactsBucket`, runs `aws cloudformation deploy --capabilities CAPABILITY_NAMED_IAM`, and prints stack outputs.
  - `scripts/seed_data.py` — Seeds `RESTAURANT#MAIN` (`CONFIG`) and 6 tables (`TABLE#1`–`TABLE#6`). Requires `boto3` (and `botocore[crt]` if using `aws login`).

## 4. DynamoDB Single-Table Schema
| Entity | `PK` | `SK` | `GSI1PK` (`DateIndex`) | `GSI1SK` | `GSI2PK` (`UserIndex`) | `GSI2SK` |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Restaurant Config | `RESTAURANT#MAIN` | `CONFIG` | — | — | — | — |
| Table | `RESTAURANT#MAIN` | `TABLE#<tableId>` | — | — | — | — |
| Slot Lock | `LOCK#<YYYY-MM-DD>#<HH:MM>` | `TABLE#<tableId>` | — | — | — | — |
| Reservation | `RES#<id>` | `METADATA` | `DATE#<date>` | `SLOT#<timeSlot>#RES#<id>` | `USER#<cognito_sub>` | `DATE#<date>#RES#<id>` |

## 5. How Team Members Should Continue

### Teammate B — Backend (Async, User Area & Admin Management)
- Extend the backend (`backend/` + new routes/Lambdas in `infra/template.yaml`) for remaining features (`F-04`–`F-06`, `F-08`–`F-10`):
  - Customer reservations (`GET /reservations/me` using `UserIndex`, `DELETE /reservations/{id}`).
  - Manager routes (`/admin/*`) checking `cognito:groups` contains `Managers`.
  - Notifications/reminders (`F-04`, `F-05`) triggered via DynamoDB Streams / EventBridge.
- **Rules for Claude Code:**
  - Keep pure CloudFormation in `infra/template.yaml`.
  - Always use Least Privilege IAM permissions.
  - Update `scripts/deploy.ps1` if adding new Lambda files/zip keys.
  - Deploy changes with `.\scripts\deploy.ps1`.

### Teammate C — Frontend (React + Vite)
- Connect to the live backend using these environment variables (`.env.local`, do not commit secrets):
  - `VITE_API_URL=<ApiEndpoint>`
  - `VITE_USER_POOL_ID=<UserPoolId>`
  - `VITE_USER_POOL_CLIENT_ID=<UserPoolClientId>`
- Start by wiring:
  1. Restaurant info & hours (`GET /restaurant`).
  2. Availability search (`GET /availability?date=YYYY-MM-DD&time=HH:MM&guests=N`).
  3. Cognito Sign-up / Sign-in (`F-07`) and sending `Authorization: Bearer <IdToken>` on `POST /reservations`.
- When ready to deploy the frontend to AWS:
  1. Run `npm run build` (outputs to `dist/`).
  2. Run `aws s3 sync dist/ s3://<FrontendBucketName> --delete`.