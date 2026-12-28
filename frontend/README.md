# TableFlow frontend

React + Vite + TypeScript client for TableFlow. Phase 0 provides routing, testing, and a service layer. Visual design waits for prototype approval.

## Local development

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Default mode is fully mocked. Implemented backend routes are **not** assumed to be deployed.

### Mock accounts

- Customer: `customer@tableflow.local` / `Password1`
- Manager: `manager@tableflow.local` / `Password1`

### Optional live mode

Set these in `.env.local` only after the backend team confirms the API is reachable:

```
VITE_USE_MOCKS=false
VITE_API_URL=<your-api-endpoint>
VITE_AWS_REGION=eu-north-1
VITE_USER_POOL_ID=<your-user-pool-id>
VITE_USER_POOL_CLIENT_ID=<your-app-client-id>
```

Vitest also loads `.env.local`, so tests must pass their config explicitly (`resolveRuntimeConfig({})`).

Live mode always uses Cognito via `amazon-cognito-identity-js`. Mock authentication cannot be combined with live authenticated endpoints.

In live mode, booking and customer self-service (F-06) use the API. Unimplemented manager routes stay on the shared mock store. Those JSON shapes are provisional until agreed with the backend team.

## Scripts

- `npm run dev` — local Vite server
- `npm test` — Vitest
- `npm run typecheck` — TypeScript project build
- `npm run lint` — oxlint
- `npm run build` — typecheck and production bundle

## Booking rules encoded in the service layer

- `GET /availability` returns tables; `POST /reservations` requires a selected `tableId`.
- Bookable slots start at `openHour`, step by `slotDurationMinutes`, and must finish by `closeHour`.
- Confirmation and reminder emails are backend processes and are not claimed by this client yet.
