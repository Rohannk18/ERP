# Quantum ERP

Sales, inventory, procurement, fulfilment and finance ERP.

- **Frontend:** React 19 + Vite + Tailwind (`frontend/`)
- **Backend:** Node + Express + TypeScript, Prisma ORM (`backend/`)
- **Database:** SQLite file for development (`backend/prisma/dev.db`); PostgreSQL-ready for production
- **Security:** sign-in with JWT, bcrypt-hashed passwords, role-based permissions on every API route
- **Tests:** Vitest + Supertest (`npm test`)

## First-time setup (Windows PowerShell)

```powershell
cd backend
npm install                 # downloads the Prisma engine for your machine
copy .env.example .env      # then edit JWT_SECRET in .env
npm run setup               # creates the database and imports data/erp_database.json
cd ..\frontend
npm install
```

`npm run setup` imports everything from the old `backend/data/erp_database.json`
(customers, products, stock, quotes, orders, POs ...) keeping the original ids.
Every user gets the password `Welcome@123` (change it with `SEED_PASSWORD` in `.env`
before running setup).

| Role | Email |
| --- | --- |
| Super Admin | alex.admin@erp.local |
| Sales Executive | rohan.sales@erp.local |
| Sales Manager | priya.mgr@erp.local |
| Inventory Manager | vikram.inventory@erp.local |
| Warehouse Manager | sanjay.wh@erp.local |
| Purchase Manager | neha.purchase@erp.local |
| Finance | ananya.finance@erp.local |
| Approver | david.approver@erp.local |

## Run it

Terminal 1 (API on port 5000):

```powershell
cd backend
npm run dev
```

Terminal 2 (web app on port 5173):

```powershell
cd frontend
npm run dev
```

Open http://localhost:5173 and sign in.

> The old `node dist/server.js` command runs the **old** JSON-file server. Use
> `npm run dev`, or `npm run build` then `npm start`.

## Useful commands (in `backend/`)

| Command | What it does |
| --- | --- |
| `npm test` | Runs the API test suite on a throwaway test database |
| `npm run db:studio` | Opens Prisma Studio to browse and edit the database |
| `npm run db:migrate` | Creates a migration after you change `prisma/schema.prisma` |
| `npm run typecheck` | TypeScript check |

## Moving to PostgreSQL

1. In `backend/prisma/schema.prisma` set `provider = "postgresql"`.
2. Set `DATABASE_URL="postgresql://user:password@host:5432/quantum_erp"` in `.env`.
3. Delete `backend/prisma/migrations`, then run `npx prisma migrate dev --name init` and `npm run db:seed`.

## Offline demo (Netlify)

The Netlify build sets `VITE_DEMO_MODE=true`, so the static site runs on in-browser sample
data with a persona switcher and no backend. Normal builds always talk to the API and show
real errors.

## Roles and permissions

Permissions are defined in `backend/src/auth/permissions.ts`. For example, a Sales Executive
can create leads, quotations and orders but cannot record payments or change settings; approval
requests can only be actioned by the role they are assigned to, and nobody can approve their own request.
