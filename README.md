# CuppaJoe? by Digit Nepal

A clean, mobile- and iPad-ready Restaurant Management & POS system built with PostgreSQL, Express (Modular Monolith), React (Vite + Tailwind CSS), and Node.js.

See [Production readiness](docs/PRODUCTION_READINESS.md) for secure deployment, signed desktop releases, backups, and the launch checklist.

## Features

- **Tables & Floor Service**: Color-coded compact table boxes (`Available`, `Occupied`, `Reserved`, `Unavailable`), click-to-view table details, inline **Table Orders** (`Served`, `+ Add`, `Delete`), **Table Transfer**, QR ordering, and direct **Payout** (`Cash`, `QR`, `Card`).
- **POS Order Entry**: Split-screen terminal with 1-tap menu grid (`Food`, `Drinks`, `Smoke`, `Combos`), category filters, live cart, and automatic KOT printing.
- **Kitchen, Bar & Smoke Displays**: Dedicated live preparation queues with auto-refresh and item-level `Ready` / `Served` tracking.
- **Billing & Payments**: Combined table checkout, itemized receipts (PDF & thermal print via QZ Tray), payment history, and Excel export.
- **Inventory & Resources**: Stock tracking, `Purchase In` / `Purchase Out`, low-stock alerts, suppliers, and customer management.
- **Reports & Super Admin**: Daily, weekly, monthly, and yearly sales reports, vendor onboarding, and SaaS subscription plans (`STARTER`, `STANDARD`, `PREMIUM`, `ENTERPRISE`).

## Architecture (Modular Monolith)

```txt
client/                     # React + Vite + Tailwind CSS frontend
  src/
    api/                    # Axios client & API service wrappers
    components/             # Shared UI primitives, Sidebar, Topbar, dialogs
    layouts/                # DashboardLayout
    pages/                  # Feature screens (Tables, New Order, Billing, Kitchen, etc.)
    utils/                  # Formatting, Excel import/export, receipt & KOT printing
server/                     # Node.js + Express Modular Monolith backend
  server.js                 # HTTP server entrypoint & graceful shutdown
  src/
    app.js                  # Express composition root
    architecture.test.js    # Automated module-boundary enforcement test
    shared/                 # Shared Kernel (config, database, middleware, utils)
    modules/                # 11 strict bounded domain modules
      auth/                 # Authentication, /me, roles, permissions, tenant scope
      users/                # Staff & user management
      vendors/              # Vendors, restaurants, branches, SaaS plans
      menu/                 # Categories & menu items
      tables/               # Floor tables & table transfer workflow
      orders/               # Order lifecycle & public QR ordering
      payments/             # Billing & payment settlement
      inventory/            # Inventory, purchases, suppliers
      customers/            # Customer profiles & order history
      reports/              # Dashboard & sales analytics
      printing/             # Printers, print jobs, QZ Tray security
desktop/                    # Electron desktop wrapper
scripts/                    # Syntax check & release preflight scripts
```

## Quick Start (Local Development)

Prerequisites: Node.js 18+ and PostgreSQL 16+ (or Docker).

```bash
npm install
cp server/.env.example server/.env   # Update DATABASE_URL & JWT_SECRET if needed
npm run db:migrate
npm run seed
npm run dev:server
npm run dev:client
```

Open:
- **Frontend**: `http://localhost:5400`
- **Backend Health**: `http://localhost:5500/api/health`

## Easy Deployment (Docker)

Deploy the full stack (PostgreSQL + Backend + Nginx Frontend) with one command:

```bash
./deploy.sh
```

Or using Docker Compose directly:

```bash
npm run docker:up
```

`deploy.sh` automatically initializes `server/.env` if missing, starts PostgreSQL, creates a timestamped SQL backup in `backups/`, runs `db:migrate` and `production:db:sync`, builds and replaces containers, and verifies `/api/health`.

Optional flags for `deploy.sh`:
- `DEPLOY_PULL=true ./deploy.sh` — pull latest changes from `origin/main` before deploying
- `RELOAD_NGINX=true ./deploy.sh` — test and reload host Nginx after container startup

## Verification & Tests

```bash
npm run verify
```

This runs:
- `npm run check:syntax` (syntax check across all backend/desktop/script files)
- `npm test` (Modular Monolith boundary tests, security/env/permission tests, print service selftest, and client Excel tests)
- `npm run build:client` and `npm run build:desktop-ui`

## Seeded Development Credentials

- **Super Admin**: `superadmin@restaurant.local` / `SuperAdmin@12345`
- **Admin**: `admin@restaurant.local` / `Admin@12345`
- **Manager**: `manager@restaurant.local` / `Manager@12345`
- **Cashier**: `cashier@restaurant.local` / `Cashier@12345`
- **Waiter**: `waiter@restaurant.local` / `Waiter@12345`
- **Kitchen**: `kitchen@restaurant.local` / `Kitchen@12345`
