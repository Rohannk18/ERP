# Quantum ERP

Sales, inventory, procurement, production, service, finance, GST and HR/payroll ERP.

## Modules

| Area | What it does |
| --- | --- |
| Sales | Leads, enquiries, quotations with versions and discount approval, sales orders, credit-limit control (hard/soft) |
| Inventory | Multi-warehouse stock, allocation, transfers with approval, stock counts/adjustments, movement history |
| Procurement | Auto and manual purchase indents, consolidated POs with approval, GRN with rejection, debit notes |
| Fulfilment | Dispatch from the allocated warehouse, delivery, execution tracking |
| Production | Versioned bills of materials with scrap %, work orders (make-to-stock or for a sales order), material issue, stage board, output booking, unused material return, auto indent for shortages |
| Service | Tickets with priority SLA, engineer assignment and history; AMC contracts with instalment billing; chargeable visits invoiced on close |
| Finance | Sales invoices, receipts, credit notes, receivables ageing; vendor bills with 3-way match (PO vs GRN vs bill), vendor payments, payables ageing |
| Accounting | Chart of accounts, automatic double-entry postings, manual journal vouchers with cost centres, day book, trial balance, P&L, balance sheet |
| GST | GSTR-1 (B2B, B2C, credit notes, HSN summary) and GSTR-3B summary; CGST/SGST vs IGST from GSTINs |
| HR & payroll | Employees, daily attendance, leave with balances (CL/SL/EL/LOP), monthly payroll with PF, ESI, PT, TDS, payslip PDFs, maker-checker approval, salary journal |
| Forecasting | Product demand (weighted moving average) with reorder suggestions; revenue trend and weighted pipeline |
| Documents | PDF quotation, invoice, credit note, payslip; email of quotes and invoices; Excel exports |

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
| Production Manager | kiran.production@erp.local |
| Service Manager | meera.service@erp.local |
| HR Manager | arjun.hr@erp.local |

## Updating an existing install

After pulling new code, run in `backend/`:

```powershell
npm install
npx prisma migrate deploy   # applies new tables, keeps your data
npm run db:seed             # adds new system accounts and the new role users; does not touch existing data
```

Set your company name, address and GSTIN in `backend/.env` (`COMPANY_*`) so PDFs and the
GST split (CGST+SGST vs IGST) are correct. Fill `SMTP_*` to send quotes and invoices by email.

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

## Accounts and sign-up

- **Create account** on the sign-in page lets anyone register with name, email, password and (optionally) company.
- The first account on an empty system becomes the Super Admin and is signed in straight away.
- Every later sign-up waits for approval. An admin opens **Users & Roles**, clicks **Review sign-up**, picks a role and approves (or rejects) it. Until then the person sees "waiting for approval" when signing in.
- Admins can still add people directly with **Add user**.

## Roles and permissions

Permissions are defined in `backend/src/auth/permissions.ts`. For example, a Sales Executive
can create leads, quotations and orders but cannot record payments or change settings; approval
requests can only be actioned by the role they are assigned to, and nobody can approve their own request.
