# TableFlow

Serverless restaurant reservation system on AWS. Customers book a table online, and managers run reservations, tables and opening hours.

## Known issue: fix first

**Any manager can manage every restaurant.** The admin API ([backend/admin_handler.py](backend/admin_handler.py)) checks that the user is in the Cognito `Managers` group, but not which restaurant they manage. It takes the restaurant from the request, so a manager of one branch can:

- read another branch's reservations, including customer names, phone numbers and email addresses
- check in, edit, cancel or mark as no-show another branch's reservations
- change another branch's tables and opening hours

The restaurant picker in the manager screens makes this a two-click action, but hiding the picker would not fix it. The API has to store which restaurants each manager owns and reject requests for any other. For requests on a single reservation, it has to check the restaurant saved on that reservation.

## Restaurants

One deployment serves several restaurants. Customers and managers switch between them with the picker.

| ID | Name |
| :--- | :--- |
| `MAIN` | Cafe Lin |
| `BSTLV` | Burger Saloon Tel Aviv |
| `BSH` | Burger Saloon Haifa |

[scripts/seed_data.py](scripts/seed_data.py) adds `MAIN` and [scripts/insert_restaurants.py](scripts/insert_restaurants.py) adds the other two. The home page has a description and address for Cafe Lin only.

## Stack

- **Frontend:** React, Vite and TypeScript on S3 behind CloudFront
- **API:** API Gateway HTTP API with a Cognito JWT authorizer
- **Compute:** Python 3.12 Lambdas
- **Data:** DynamoDB single-table design
- **Email and reminders:** DynamoDB Streams and EventBridge Scheduler
- **Infrastructure:** CloudFormation ([infra/template.yaml](infra/template.yaml))

## Run the frontend locally

```bash
cd frontend
npm install
npm run dev
```

With no configuration it runs on mock data, which has a single restaurant, so the picker is hidden. [frontend/.env.example](frontend/.env.example) lists the settings for connecting to the live API.

## Test

```bash
cd frontend && npm test && npm run lint && npm run build
```

```bash
pip install -r backend/requirements-dev.txt pytest
python -m pytest backend/tests
```

## Deploy

Deploy the backend first, then the frontend.

```bash
scripts/deploy_MAC_OS.sh          # Windows: scripts/deploy.ps1
bash scripts/deploy_frontend.sh   # Windows: scripts/deploy_frontend.ps1
```

The backend script needs `SMTP_EMAIL` and `SMTP_APP_PASSWORD` in `.env`. The frontend script reads its settings from the `tableflow-dev` stack outputs.

## Docs

- [Overview](OVERVIEW.md)
- [Features](docs/features.md)
- [API](docs/API.md)
- [Database](docs/DB.md)
