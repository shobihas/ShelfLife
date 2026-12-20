# ShelfLife

A MERN-stack app that helps households and small grocery stores track food inventory, log consumption and waste, and understand how much food (and money) they're saving or losing.

## Features

- **Inventory management** — Add, edit, and soft-delete food items with quantities, units, categories, optional price, and expiry dates.
- **Automatic expiry status** — Each item is classified as `fresh`, `expiring_soon`, or `expired` at read time (never stored). The threshold (1–14 days) is configurable per account in Settings.
- **Consumption and waste logging** — Record how much of an item was consumed or wasted. Quantity is decremented atomically; a concurrent overdraft returns 409 instead of going negative.
- **Waste report** — Aggregated by category and unit (units are never mixed). Shows quantity wasted and value wasted per group.
- **Dashboard** — Date-range summary of food saved, food rescued (consumed while expiring soon), food wasted, and overall save rate. Excludes items without a price from money totals and reports how many were excluded.
- **Daily expiry notifications** — A `node-cron` job runs at 08:00 UTC every day and creates in-app notifications for items expiring within the threshold or already expired. Notifications are deduplicated by a unique index on `(userId, itemId, notifDate)`.
- **Session management** — JWT authentication (7-day tokens). Expired sessions are detected by an Axios response interceptor and redirect to the login page with a "Session expired" banner.
- **Settings page** — Update the expiring-soon threshold (1–14 days). Email is shown read-only.
- **Mobile responsive** — All pages respond at 600 px with stacking layouts and horizontally scrollable tables.

## Stack
| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 8, React Router v7, CSS Modules |
| Backend | Node.js, Express 4 |
| Database | MongoDB, Mongoose 9 |
| Auth | JWT (jsonwebtoken), bcryptjs |
| Scheduler | node-cron |
| Testing | Jest, Supertest, mongodb-memory-server |

## Architecture

```
ShelfLife/
├── client/               # Vite + React frontend
│   └── src/
│       ├── api/          # Axios client with auth + 401 interceptors
│       ├── context/      # AuthContext, NotificationContext
│       ├── components/   # Layout, NotificationBell, StatusBadge
│       └── pages/        # Inventory, Dashboard, Reports, Notifications, Settings, Login, Register
└── server/               # Express backend
    ├── config/           # Mongoose connect
    ├── controllers/      # Route handlers
    ├── jobs/             # expiryNotifier cron job
    ├── middleware/        # JWT auth
    ├── models/           # User, Item, Log, Notification
    ├── routes/           # Express routers
    ├── utils/            # computeStatus, toUtcMidnight
    └── __tests__/        # Jest test suites
```

## Data model summary

**User** — email, hashed password, `expiringSoonDays` (1–14, default 3).

**Item** — userId, name, category (8 values), quantity `{value, unit}` (6 unit enum values), optional `pricePerUnit` ($/stored-unit), `expiryDate` (UTC midnight), `isDeleted` soft-delete flag.

**Log** — userId, itemId, type (`consumed`|`wasted`), quantity `{value, unit}`, full snapshot of the item at write time (name, category, unit, pricePerUnit, expiryDate, computed `itemStatusAtLog`), `loggedAt`.

**Notification** — userId, itemId, `notifDate` (YYYY-MM-DD string), type (`expiring_soon`|`expired`), `itemName` snapshot, `read` boolean. Unique index on `{userId, itemId, notifDate}`.

## API overview

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Sign in, receive JWT |
| GET | `/api/items` | List items (filter: category, status) |
| POST | `/api/items` | Create item |
| GET | `/api/items/:id` | Get one item |
| PATCH | `/api/items/:id` | Update item |
| DELETE | `/api/items/:id` | Soft-delete item |
| POST | `/api/logs` | Log consumption or waste (atomic qty decrement) |
| GET | `/api/logs` | List logs (filter: type, category, startDate, endDate) |
| GET | `/api/reports/waste` | Waste report (filter: startDate, endDate, category) |
| GET | `/api/dashboard` | Dashboard summary (filter: startDate, endDate) |
| GET | `/api/notifications` | List notifications (filter: read) |
| PATCH | `/api/notifications/:id/read` | Mark one notification read |
| PATCH | `/api/notifications/read-all` | Mark all notifications read |
| GET | `/api/users/me` | Get current user (email, expiringSoonDays) |
| PATCH | `/api/users/me` | Update expiringSoonDays |

## Setup

### Prerequisites

- Node.js 20.19+ or 22.12+
- MongoDB (local or Atlas)

### Install dependencies

```bash
npm install --prefix server
npm install --prefix client
```

### Environment

```bash
cp server/.env.example server/.env
# Edit server/.env — set MONGO_URI and a strong JWT_SECRET
```

## Running the app

```bash
# Terminal 1 — backend (port 5000)
npm run dev --prefix server

# Terminal 2 — frontend (port 5173, proxies /api to :5000)
npm run dev --prefix client
```

Open http://localhost:5173.

## Seed demo data

Creates a demo account (`demo@shelflife.app` / `demo1234`) with 8 items and 8 logs that exercise every dashboard bucket. Requires a running MongoDB pointed to by `MONGO_URI`.

```bash
npm run seed --prefix server
```

The script prints the expected dashboard totals so you can compare them to what the UI shows. It is idempotent — running it again deletes and recreates only the demo user's data; no other account is touched.

> **Safety:** the script refuses to run when `NODE_ENV=production`.

## Trigger notifications manually

The notification job runs daily at 08:00 UTC while the server is running. To create today's notifications immediately:

```bash
npm run notify --prefix server
```

It checks every account in the database and is safe to run more than once: each item gets at most one notification per day.

## Running tests

```bash
npm test --prefix server
```

Tests use `mongodb-memory-server` — no external MongoDB required. The suite covers auth, items (including concurrent overdraft), logs, notifications (including cron idempotency), reports, and seed correctness (dashboard totals and bystander isolation).

## Screenshots

### Login

![Login page](docs/screenshots/login.png)

### Inventory

![Inventory with expiry status badges](docs/screenshots/Inventory.png)

### Dashboard

![Dashboard showing food saved, wasted, save rate and rescued](docs/screenshots/dashboard.png)

### Waste report

![Waste report by category and unit](docs/screenshots/reports.png)

### Notifications

![Expiry notifications](docs/screenshots/notifications.png)

### Settings

![Settings page with the expiring-soon threshold](docs/screenshots/settings.png)

## Known limitations

- Single account per household — there is no multi-user role system.
- Notifications are in-app only; no email or push.
- The expiry-status threshold is per account, not per item.
- Quantities use a fixed unit enum; free-text units are not supported.
- The seed script connects to the real `MONGO_URI`; a `NODE_ENV=production` guard is the only safety net against pointing it at a production database.
- Expiry dates and "today" use UTC, so a status can change a few hours before or after local midnight.
- The React pages were tested manually; only the API has automated tests.
- `npm audit` still reports moderate issues in Jest and node-cron dependencies.

## AI development experience

I used the Code0 (CodeZero) VS Code extension to plan, build, test and debug ShelfLife. I also used Claude for guidance: it suggested prompts, reviewed Code0's plans and fixes, fixed one test setup problem itself, and helped write this section.

### 1. Planning the application

- **How Code0 helped:** It asked about login, units, notifications and how to measure "food saved", then produced a plan split into phases.
- **What was checked:** The plan was reviewed before approval. The review found that the demo data used total prices where the app expects a price per unit, so 500 g of yoghurt would have been worth $1,500.
- **Outcome:** The plan was corrected before the demo data was written, and all 23 tasks were completed.

![Code0 completion plan](docs/screenshots/code0-plan.png)

### 2. Fixing failing seed tests

- **How Code0 helped:** When I ran the test suite, all 5 new seed tests failed. Code0 found that the seed code set `password`, but the `User` model expects `passwordHash`.
- **What I verified:** I asked for an extra test proving the demo password is stored as a hash, then compared the live dashboard with the expected totals.
- **Outcome:** All 63 tests passed, and the dashboard matched: $3.15 saved, $8.75 wasted and a 26.5% save rate.

![Prompt with the failing tests](docs/screenshots/code0-bugfix-prompt.png)

![Code0's root cause and proposed fix](docs/screenshots/code0-bugfix.png)

### 3. Fixing the price display

- **How Code0 helped:** Frozen peas at $0.004/g were shown as $0.00. Code0 traced this to `toFixed(2)`.
- **What I verified:** I confirmed the bug in the browser. Code0's first fix would have shown $2.50 as $2.5, so it was rejected and replaced.
- **Outcome:** Small prices ($0.004/g) and normal prices ($2.50/kg) both display correctly.

### 4. Fixing decimal quantities

- **How Code0 helped:** After logging 0.1 kg twice from 0.3 kg, the app showed 0.09999999999999998 kg and would not accept the last 0.1. Code0 explained the rounding problem and proposed a fix that keeps the update atomic.
- **What I verified:** I reproduced the bug in the browser, asked for stricter validation and more tests, and repeated the steps with a new item.
- **Outcome:** The new item showed exactly 0.1 kg, and all 68 tests passed.

![Rice before the fix (left) and after the fix (right)](docs/screenshots/rice-before-after.png)

### 5. Upgrading Mongoose

- **How Code0 helped:** `npm audit` reported a critical issue in the MongoDB driver, so Code0 updated the code for Mongoose 9.
- **What was checked:** Code0 said pipeline updates needed no change. The official migration guide says they throw an error without `updatePipeline: true`, so the plan was corrected.
- **Outcome:** The tests then hung, and Code0 could not find the cause. Claude traced it to how the new driver loads a module under Jest and fixed the test helper. All 68 tests pass and no critical issues remain.
