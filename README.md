# Business Management System

An Android app that lets a small shop run its stock, sales, customer dues and cash from one phone.

Final project for **CSE 300: Software Development Project III**, Department of CSE,
Bangladesh University of Business and Technology (BUBT). Fall 2026, Intake 47, Section 3.

| Name | ID |
|---|---|
| Rakibul Hasan Rohan | 20244203053 |
| Md Eklas Uddin Sheikh | 20244203049 |
| Abu Rihan Hridoy | 20244203067 |
| Arafat Rahman | 20244203083 |
| Sumaiya Islam | 20244203084 |

Supervised by **Sumona Yeasmin**, Lecturer, Department of CSE.

<p>
  <img src="docs/screenshots/home.jpg" width="200" alt="Home">
  <img src="docs/screenshots/new-sale.jpg" width="200" alt="New sale">
  <img src="docs/screenshots/invoice.jpg" width="200" alt="Invoice">
  <img src="docs/screenshots/cashbook.jpg" width="200" alt="Cashbook">
</p>

## The problem

Most small shops near our campus keep their records in a notebook. Stock counts drift from what is on
the shelf, customer dues get lost on loose pages, customers get no proper invoice, and the owner cannot
see what the staff changed. This project moves that work onto an Android phone, with every business
rule checked on a server.

## Features

- **Login and roles.** Owner and Staff accounts. Staff get only the permissions the owner gives them,
  with presets such as Cashier and Stock staff. One active login per account.
- **Dashboard.** Today's sales, money in and out, total customer due and recent sales.
- **Inventory.** Products with SKU, category, selling price and variants such as `Black / M`.
  Low-stock labels.
- **Receive stock.** Purchases from suppliers create stock batches with purchase and selling price.
- **New sale.** Three steps (products, payment, review). Stock is taken from the oldest batch first.
  Every amount is calculated in whole paisa on the server.
- **Invoice.** Share the invoice as a PDF or send it by email. Return items or void the sale, always
  with a reason.
- **Customers and dues.** Opening due, due per invoice, and later payments paid to the oldest due first
  or to chosen invoices, with numbered receipts.
- **Cashbook.** Money in, expenses, supplier payments and other money out, with filters and totals.
- **Owner tools.** Staff management, an activity log of every change, and store settings
  (name, logo, invoice prefix, stock alert limit).

## Tech stack

| Part | Technology |
|---|---|
| Android app | React Native 0.88, Expo SDK 58, Expo Router, TypeScript |
| Backend API | NestJS 11 (Node.js 24), REST, JWT login |
| Database | PostgreSQL 17 with Prisma ORM |
| Other | Expo SecureStore, Expo Notifications, PDFKit, Docker |
| Tests | Vitest (API), Node test runner (mobile) |

```
Android app (Expo)  ──HTTPS + JWT──▶  NestJS API  ──Prisma──▶  PostgreSQL
                                         │
                                         ├─ PDF invoices (PDFKit)
                                         ├─ Invoice email (SMTP)
                                         └─ Sign-in alerts (Expo push)
```

## Run it locally

You need Node.js 24, npm 11, Docker Desktop and the Expo Go app (SDK 58) on an Android phone.
The phone and the computer must be on the same Wi-Fi.

```sh
npm install
npm run setup            # starts PostgreSQL in Docker, applies migrations, adds demo data
npm run dev:api          # API on http://localhost:3100/api (docs at /api/docs)
```

In a second terminal:

```sh
npm run mobile:connect                     # points the app at this computer's LAN address
npm run start --workspace @versity/mobile  # starts Expo; scan the QR code with Expo Go
```

Demo login after `npm run setup`: **admin** / **12345678** (local demo database only).

## Project structure

```
apps/api/             NestJS REST API, Prisma schema and migrations
apps/mobile/          React Native + Expo Android app
packages/contracts/   Types and business rules shared by the app and the API
deploy/               Docker files and scripts for the live server
docs/                 Design notes and screenshots
```

## Tests

```sh
npm run test:api                            # API tests (816), some on a real database
cd apps/mobile && node --import tsx --test src/lib/*.spec.ts && cd ../..   # mobile tests (172)
npm run typecheck
```

## More screenshots

<p>
  <img src="docs/screenshots/login.jpg" width="160" alt="Login">
  <img src="docs/screenshots/inventory.jpg" width="160" alt="Inventory">
  <img src="docs/screenshots/product.jpg" width="160" alt="Product details">
  <img src="docs/screenshots/receive-stock.jpg" width="160" alt="Receive stock">
  <img src="docs/screenshots/sales.jpg" width="160" alt="Sales">
</p>
<p>
  <img src="docs/screenshots/customer-payments.jpg" width="160" alt="Customer payments">
  <img src="docs/screenshots/return-items.jpg" width="160" alt="Return items">
  <img src="docs/screenshots/staff.jpg" width="160" alt="Staff">
  <img src="docs/screenshots/activity.jpg" width="160" alt="Activity log">
  <img src="docs/screenshots/settings.jpg" width="160" alt="Settings">
</p>
