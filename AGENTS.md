# TableFlow — Project Architecture & Engineering Standards

## 1. Core Architectural Stack (100% Serverless on AWS)
- **Infrastructure as Code (IaC):** Pure **AWS CloudFormation** (`infra/template.yaml`) ONLY. Do NOT use AWS SAM, CDK, or Terraform. Every AWS resource must be parameterized by `EnvironmentName` (`dev`, `staging`, `prod`) so the entire stack deploys cleanly from scratch into any AWS account.
  - The one exception is `infra/bootstrap.yaml`, used on the first deploy only: it creates the artifacts bucket so the Lambda zips can be uploaded before `infra/template.yaml` creates the functions. Its `LambdaArtifactsBucket` must stay identical to the one in `template.yaml`.
- **Database:** **Amazon DynamoDB** Single-Table Design (`TableFlowData-${EnvironmentName}`, `PAY_PER_REQUEST`, DynamoDB Streams enabled with `NEW_AND_OLD_IMAGES`).
  - Entities: `RESTAURANT#MAIN` (`CONFIG` and `TABLE#<tableId>`), `LOCK#<date>#<timeSlot>` (`TABLE#<tableId>`), and `RES#<reservationId>` (`METADATA`).
  - Indexes: `DateIndex` (`GSI1PK` / `GSI1SK`) for manager daily/weekly queries, and `UserIndex` (`GSI2PK` / `GSI2SK`) for customer reservation history.
  - Concurrency: Booking creation MUST use `TransactWriteItems` writing both the `LOCK` item (`ConditionExpression: "attribute_not_exists(PK)"`) and the `RES` item atomically.
- **Authentication & Authorization:** **Amazon Cognito User Pool** with two groups: `Customers` and `Managers`.
- **API Layer:** **Amazon API Gateway HTTP API (`AWS::ApiGatewayV2::Api`)** with a native Cognito **JWT Authorizer** and built-in CORS.
  - Public routes: `GET /restaurants`, `GET /restaurant`, `GET /availability`.
  - Authenticated Customer/Manager routes: `POST /reservations`, `GET /reservations/my`, `PUT /reservations/{id}`, `DELETE /reservations/{id}` (enforce `userId == jwt.sub` unless user is in `Managers`).
  - Manager-only routes (`/admin/*`): Enforce `Managers` group membership in `cognito:groups`.
- **Compute & Async Workflows (Python 3.12 Lambdas):**
  1. `BookingAndCapacityFunction`: Handles HTTP API routes, input validation, atomic bookings, and scheduling/deleting EventBridge reminders.
  2. `NotificationWorkerFunction`: Triggered by DynamoDB Streams to send confirmation, modification, and cancellation emails via **Amazon SES**.
  3. `ReminderWorkerFunction`: Triggered by one-time **Amazon EventBridge Scheduler** tasks hours before a reservation to send reminder emails via **Amazon SES**.
- **Frontend:** React + Vite + TypeScript hosted on a private **Amazon S3** bucket behind **Amazon CloudFront** (Origin Access Control).

## 2. Mandatory Coding & Repository Rules
- **Feature Traceability:** Every backend Lambda handler, helper function, and major frontend component MUST include a top comment listing the Feature ID(s) it implements (`F-01` through `F-10`).
- **Least Privilege IAM:** Every Lambda function gets its own dedicated IAM Execution Role with narrowly scoped permissions.
- **Input Validation:** Validate all query parameters, JSON payloads, dates, time slots, and guest counts before calling AWS services.
- **Clean Git Hygiene:** Never commit `node_modules/`, `.venv/`, `__pycache__/`, `dist/`, `.env`, or `*.zip`.
