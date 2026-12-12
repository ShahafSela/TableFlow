# TableFlow Project Rules & Feature Mapping

## Mandatory Code Rules
1. **Infrastructure as Code:** Every AWS resource MUST be defined in `infra/template.yaml` using pure AWS CloudFormation. Never make manual console changes without updating the template.
2. **Feature Traceability Comments:** Every function, Lambda handler, and major frontend component MUST include a comment at the top referencing the exact Feature ID(s) it implements (e.g., `# Implements: F-02, F-03`).
3. **Input Validation:** Validate all incoming API payloads, query parameters, dates, and guest counts before touching DynamoDB.

## Feature ID Reference (`F-01` to `F-10`)
- **F-01**: Get restaurant details & operating hours (`GET /restaurant`)
- **F-02**: Check real-time table availability (`GET /availability`)
- **F-03**: Create atomic reservation via DynamoDB TransactWriteItems (`POST /reservations`)
- **F-04**: Send immediate email confirmation via DynamoDB Streams + SES (`NotificationWorker`)
- **F-05**: Schedule pre-arrival reminder via EventBridge Scheduler (`ReminderWorker`)
- **F-06**: Customer view, modify, or cancel reservation via unique token (`GET/PUT/DELETE /reservations/{id}`)
- **F-07**: Manager authentication via Amazon Cognito (`Managers` group)
- **F-08**: Manager dashboard & weekly occupancy metrics (`GET /admin/reservations`)
- **F-09**: Manage restaurant tables & operating hours (`GET/POST/PUT /admin/tables`)
- **F-10**: Manual manager check-in, update, or cancellation (`PATCH /admin/reservations/{id}`)