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
| PATCH | `/api/items/:id` | Update item |
| DELETE | `/api/items/:id` | Soft-delete item |
| POST | `/api/logs` | Log consumption or waste (atomic qty decrement) |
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

<!-- SCREENSHOT: Login page -->

<!-- SCREENSHOT: Inventory page — card grid with status badges -->

<!-- SCREENSHOT: Dashboard — four stat cards -->

<!-- SCREENSHOT: Reports — waste table by category and unit -->

<!-- SCREENSHOT: Notifications — unread items highlighted -->

<!-- SCREENSHOT: Settings — expiring-soon threshold input -->

## Known limitations

- Single account per household — there is no multi-user role system.
- Notifications are in-app only; no email or push.
- The expiry-status threshold is per account, not per item.
- Quantities use a fixed unit enum; free-text units are not supported.
- The seed script connects to the real `MONGO_URI`; a `NODE_ENV=production` guard is the only safety net against pointing it at a production database.

<!-- CODE0: Add your Code0 experience notes here -->
