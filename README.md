# Versity Business Management

A standalone university inventory and sales project, copied from the Afia application and adapted for ordinary products. This repository contains the API, adapted web client and a separate React Native + Expo Android foundation in `apps/mobile`.

## Run locally

```sh
npm install
npm run setup
npm run dev
```

Docker Desktop must be running for setup. Setup creates only this project's database, applies migrations and adds repeatable demo data. Existing application data is preserved when setup or seeding is rerun. Stop the app with Ctrl+C; the dev launcher stops only its own API/web processes.

- Web: http://localhost:5184
- API: http://localhost:3100/api
- API documentation: http://localhost:3100/api/docs
- PostgreSQL: localhost:5443 / `versity_business_management`
- Database viewer: `npm run db:studio` (port 5557)

Local demo login: **admin** / **12345678** (this isolated university copy only). Bootstrap creates the configured account only when the user table is empty. For an existing database, `npm run local:admin` provisions this requested local Owner account with audit history; existing accounts and business records are preserved. This is a local demonstration credential, not a production setup.

## Separate from Afia

- Dedicated Compose project, container `versity-business-postgres` and named volume.
- Fresh database credentials and JWT secret in the ignored root `.env`.
- Dedicated login cookie `versity_session`, browser storage keys and ports.
- Workspace names `@versity/api`, `@versity/web`, `@versity/contracts`.
- Private uploads use `apps/api/.versity-invoice-storage`.
- Copied production credentials/uploads were removed. SMTP is unconfigured, so the demo cannot send invoice emails through Afia's account.
- Original deployment scripts are disabled; the copied Git origin was removed. No commit or push was made.
- Runtime, Prisma migrations and seed refuse database names other than `versity_business_management`.

The database is a fresh university database, not a backup or connection to Afia. Do not point this copy at the original database or production host. The original project's files remain unchanged.

## Ordinary products

Product masters have SKU/item code, name, category, description and a default selling price. Each product has textual variants such as `Standard`, `Black`, `Black / M`, or `Blue / 32`.

- Receive purchases using integer `quantity` and optional `unitCost` per variant. The API computes purchase totals; receiving stock does not create a supplier payment.
- Sell using `mode: "BY_UNIT"`, positive whole `quantity`, and `unitPrice`. The API computes prices using integer cents, aggregates repeated variant rows, validates stock and allocates the oldest batches.
- Optional `BY_METER` remains available for measured fabric. Piece-only items have zero Meter and do not trigger low-Meter warnings.
- Customer due, later payments, invoices, cashbook, permissions and activity remain available.
- Multiple categories in one store are supported. Multiple independent stores, IMEI/serial tracking, warranties, returns and offline posting are not included.
- Clothing sizes are stock variants, not separate structured size fields. For example, `Black / M` and `Black / L` have independent quantities.

Demo data: 8 products, 15 variants, 4 suppliers/containers, 3 customers, and 2 sales including one with ৳300 due. Categories include gadgets, clothing, stationery and home essentials. Run `npm run db:seed` to add any missing demo records without duplicating them.

## Android app workflow

Continue from [the current mobile workflow/checkpoint](docs/MOBILE-WORKFLOW.md); it records implementation order, decisions, checks and the exact next task for another chat.

Run `npm run mobile:connect` to detect/verify the current LAN API and configure the mobile public URL, then restart Expo.

## Android app preview

The native Expo client now lives in `apps/mobile`. Start it from this root:

```sh
npm run start --workspace @versity/mobile
```

Open it manually with an SDK-compatible Expo Go app on your Android phone, then sign in with this university store account. The current mobile direction is light surfaces with a blue primary and subtle gradients (see `apps/mobile/src/theme.ts`). The app is live-only: login, inventory and posting use the existing university API configured in `apps/mobile/.env`; there is no sample mode.

See [mobile setup and manual test guide](apps/mobile/README.md). Sales list/invoice reading, quantity-based New Sale checkout and manual Receive Stock with separate purchase/selling prices are connected. Customer accounts, due-payment allocation and receipt reading are also connected. Customer creation and initial Opening Due are connected too. Supplier/container/purchase directories and details are connected; product/variant and default selling-price editing is connected too. Cashbook ledger, filters, summary, native source details and four manual financial-entry workflows with exact-request recovery are connected; manual financial-entry void review/reason/status recovery is connected too; shared Settings/store profile with Owner review/save is connected; own Account/email/password is connected too; Owner Staff directory/create/edit/access is connected; Staff activation/deactivation/password reset with separate review is connected too; soft deletion and Owner Activity remain future phases. No APK or device test is claimed by the foundation.

## Android client integration

Use the API from a separate React Native + Expo client. A physical phone needs the computer's reachable LAN address or a separately hosted HTTPS API; `localhost` on the phone refers to the phone itself.

`POST /api/auth/login` accepts `{ "identifier": "owner", "password": "..." }` and returns `{ "user": ..., "token": ... }`. Store the token in platform secure storage and send `Authorization: Bearer <token>` on authenticated requests. Existing browser authentication continues to use the isolated HttpOnly cookie. Logout/password reset invalidates sessions through the existing server rules.

Relevant endpoints:

- `GET /api/products?search=...` — product names, category, default price and available quantity.
- `GET /api/inventory/items?search=...` — inventory grouped by product, variant and container batch.
- `POST /api/purchases/receive` — supplier, container, product metadata and variant quantities/costs.
- `POST /api/sales` — quantity/unit-price sale and due calculation.
- Existing customer, payment, supplier, container, finance and staff endpoints.

See `docs/locked-requirements.md` and the API docs for complete payloads. The inherited commercial-invoice OCR importer remains specialized to its existing document format; use manual purchasing for ordinary gadget/clothing receipts.

## Checks

```sh
npm run typecheck --workspace @versity/contracts
npm run typecheck --workspace @versity/api
npm run build --workspace @versity/api
npm run test:api -- --maxWorkers=4
npm run typecheck --workspace @versity/web
npm run build --workspace @versity/web
```

No browser automation is run. Browser and visual testing are performed manually by the project owner.
