# Android app handoff — Versity Business Management

**Current override (22 October): app is live-only; historical sample/demo instructions below are obsolete. New Sale and Receive Stock are connected. Use `docs/MOBILE-WORKFLOW.md` for current state and manual test limits. Do not recreate sample mode.**

Recorded: 21 October 2026, Asia/Dhaka. This file transfers decisions from the project preparation chat; inspect the live repository before making changes.

## Work in the correct project

Project root: `/Users/ruhan/Desktop/versity business management`.

Protected original: `/Users/ruhan/Desktop/Afia leather inventory`. Do not edit it, run its scripts, connect to its database or use its deployment/SMTP credentials.

Read these before starting:

1. `AGENTS.md`
2. `docs/locked-requirements.md` — the university scope at the top overrides copied Afia-specific rules.
3. `README.md`
4. This handoff and the relevant actual API/contracts.

The repository has substantial uncommitted work, including changes inherited from the copy. Do not reset, discard, stash or overwrite that work. There is no configured Git origin for the copy. Do not commit or push without an explicit request.

## What the user wants

- A university Android project built with React Native + Expo and TypeScript.
- A new mobile design and navigation. Reuse the backend and business workflows; do not wrap the website in a WebView or copy its page layouts.
- A general single-store inventory/sales application for gadgets, clothing, stationery and other ordinary products.
- Keep suppliers, containers, purchase batches, customer due/payments and existing business workflows.
- Brand name and colors may change. The exact final mobile brand and visual direction are undecided; `Versity Business Management` is the current working name. The inherited cognac leather appearance is not a locked mobile design requirement.
- No browser automation unless explicitly requested. The user performs browser and visual testing manually. Ask separately before using emulator/device automation; do not treat mobile work as permission for it.

## Current implementation

- `apps/api`: NestJS, TypeScript, Prisma, PostgreSQL.
- `packages/contracts`: shared TypeScript contracts, money helpers and permission definitions.
- `apps/web`: existing React/Vite web client, adapted for ordinary product names, category, default selling prices, quantity and unit cost.
- Workspace names: `@versity/api`, `@versity/web`, `@versity/contracts`.
- **Update: `apps/mobile` now contains the Expo/TypeScript native foundation.** See the implementation update below. No Android APK has been built or tested.
- Mobile location: `apps/mobile`, with its own scripts and configuration. The foundation implementation is recorded below.
- Use compatible current Expo/React Native packages when starting; do not upgrade existing API/web dependencies as part of mobile setup.
- The root frontend-only rule protects web redesigns. A new explicit Android request authorizes creating `apps/mobile` and the minimum root workspace/lockfile wiring; it does not authorize a backend rewrite.

## Isolation that must remain intact

| Resource | University copy |
| --- | --- |
| Database | `versity_business_management` |
| PostgreSQL host port | `5443` |
| API | `http://localhost:3100/api` |
| Web | `http://localhost:5184` |
| API documentation | `http://localhost:3100/api/docs` |
| Database viewer | `npm run db:studio`, port `5557` |
| Docker container | `versity-business-postgres` |
| Compose project | `versity-business-management` |
| Browser session cookie | `versity_session` |
| Private invoice storage | `apps/api/.versity-invoice-storage` |

The root `.env` contains fresh local secrets. Do not print, copy into the mobile bundle, or commit them. Mobile receives only the public API base URL, never database credentials or the JWT signing secret.

Runtime, Prisma configuration and seed reject database names other than `versity_business_management`. Keep this safeguard. Original deployment scripts are disabled and SMTP is unconfigured.

Local setup: `npm run setup`; API/web development: `npm run dev`. Check for already-running services before launching another instance. Seeding is repeatable and does not reset data.

## Business rules and API shapes

- Piece-based sales: `mode: "BY_UNIT"`, positive integer `quantity`, and `unitPrice`.
- The API computes totals using integer cents; a client preview is not authoritative.
- Optional measured fabric sales use `BY_METER` and the existing decimal rules. Piece-only products have zero Meter.
- Products have item code/SKU, name, optional category/description and optional `defaultPrice`.
- General variants use the existing `color` string: `Standard`, `Black`, `Black / M`, `Blue / 32`. Each size/color combination has independent stock. Do not assume a structured size or category-table API exists.
- Purchase items accept product metadata; each variant accepts `quantity`, optional `unitCost` and optional `totalMeter`. The API derives purchase cost. Receiving a purchase does not pay its supplier.
- `GET /products?search=...` returns product/variant IDs, name, category, default price, available quantity and Meter. A default selling price may be overridden on a sale.
- `GET /inventory/items?search=...` groups stock by product, variant and container batch.
- `POST /purchases/receive` receives supplier/container stock.
- `POST /sales` creates a sale and its invoice/customer accounting.
- Other existing endpoints cover customers, due receipts, suppliers, containers, cashbook, settings, activity and staff. Inspect controllers and `packages/contracts/src/index.ts` for exact payloads and permissions.
- Preserve oldest-batch allocation, aggregate repeated sale rows before stock validation, invoice numbering, immutable snapshots, due allocation, account locking, idempotency, staff permissions and audit history.
- Do not calculate/store a second editable customer balance in the mobile app.

## Native authentication and networking

`POST /auth/login` accepts `identifier` and `password`, returning `{ user, token }`. Browser login also sets the isolated HttpOnly cookie. A native client sends `Authorization: Bearer <token>`.

Use appropriate platform secure storage for the token. Handle restoration, sign-out, revoked sessions, 401 responses and current staff permissions. Do not expose passwords/tokens in logs or analytics. Follow existing server revocation behavior rather than inventing new token semantics.

Make the public API base URL configurable for Android. On a physical phone, `localhost` is the phone itself; use a reachable development LAN address or a separate hosted API. Account for Android emulator networking and development HTTP restrictions explicitly when testing. Do not hardcode an unknown LAN address or weaken release networking rules for a local demo.

The API still needs network access; database credentials stay server-side. Offline sale/payment posting has not been implemented.

## Demo data and verification already completed

- 8 products, 15 variants, 4 suppliers/containers, 3 customers and 2 sales.
- Categories: gadgets, clothing, stationery, home/lifestyle.
- Initial available stock: 490 units; one demo invoice has ৳300 due. These values can change after use.
- University invoice prefix: `VB-`. Sequence gaps are valid; do not reset invoice numbering to make the demo look sequential.
- Local demonstration login is documented in `README.md`; it is not a production credential.
- At preparation handoff: 45 backend test files / 788 tests passed; API, contracts and web typechecks passed; API and web builds passed.
- HTTP checks covered login, isolated cookie, bearer access, category/product search, invalid purchase validation, demo due and invoice PDF.
- Repeat seeding did not duplicate demo records.
- Original-project file fingerprints were unchanged. No original database writes, dependency version upgrades, commits or pushes were made.
- These are historical results, not evidence that a future Android app has passed. Native build, device behavior and visual testing remain unverified.

## Recommended implementation order (proposal)

1. Inspect source, summarize the app flow and propose the mobile visual direction. Keep unsettled branding explicit.
2. Add a minimal Expo/TypeScript app, native navigation, public API configuration, secure login/session restoration and a reusable native screen/form system.
3. Connect login, inventory/product search and product details to the real API first. Implement loading, empty, error, retry, permission and expired-session states.
4. Add quantity/unit-price sales, customer selection and invoice details; then purchases, suppliers and containers.
5. Add customer due/payments and cashbook; then settings/account and role-appropriate administration/activity.
6. Build an installable Android APK and document the manual demo/testing steps. Do not claim completion without actually producing and verifying the build to the extent available.

Use native components and patterns appropriate to React Native. Web shadcn/Radix components and browser printing cannot be imported directly as native UI. Reuse portable contracts/helpers where practical. Inspect and handle any browser-specific PDF/file behavior separately.

Do not invent unsupported features: multiple independent stores, IMEI/serial tracking, warranties, returns, customer credit and offline posting are outside the current scope. The inherited commercial-invoice OCR parser is specialized; it does not promise arbitrary gadget receipt parsing.

## Checks for future work

Run checks for the files actually changed. Define and run mobile checks once its scripts exist; do not invent a passing mobile command now.

- API changes: relevant API tests, API typecheck/build.
- Contract changes: contracts typecheck and affected consumers.
- Web changes only: the existing relevant web typecheck/build required by `AGENTS.md`.
- Always inspect `git diff --name-only` before finishing; report backend/contract changes and any unverified native build steps.

Keep this handoff updated with material mobile decisions and the next concrete step. Record remaining work accurately; do not replace unknowns with assumptions presented as facts.


## Mobile foundation implementation update — 21 October 2026

The user approved the three-screen concept (Login, Home, Inventory): soft charcoal, existing cognac accent with readable tonal variants, restrained warm gradients, native navigation. This explicit mobile decision overrides the inherited light-only web appearance for `apps/mobile`; it does not redesign the web client. `Versity` remains a working name; final identity and store assets are undecided.

Implemented in `apps/mobile`:

- Expo SDK 57 (corrected from SDK 58 for physical-phone Expo Go compatibility), React Native, TypeScript and Expo Router with five tab destinations, sign-in protection, product details and standard native stack behavior.
- Shared native theme/forms, keyboard handling, safe areas and labeled touch targets.
- Explicit sample store with illustrative fixtures, no backend calls or posting.
- Real bearer login, Expo SecureStore token storage, `/auth/me` restoration/current permissions on foreground, 401 handling and existing server logout semantics. Logout revokes the user's sessions according to the backend; no alternative token rules were added.
- Real `/inventory/summary` and `/inventory/items` browsing/search, local category filtering, product variants and container batches. Home uses the real summary contract rather than inventing Money In/Out or recent-sale values.
- Loading, error/retry, empty and permission states. Sales/Customers tabs and remaining menu workflows explicitly show next-phase status; they do not post records.
- Mobile-only Metro resolution of NodeNext `.js` imports to the existing shared contract TypeScript sources. Backend, web and contracts remain unchanged by this implementation.

Root workspace globs already cover `apps/mobile`; only the lockfile needs new dependency wiring. Existing dependency versions are preserved. Mobile instructions and manual acceptance checklist are in `apps/mobile/README.md`. Do not copy root secrets into the public mobile environment file.

Verification completed for this foundation: mobile typecheck, lint, SDK dependency compatibility and Android Metro export all passed. An export is a JavaScript/assets bundle, not an installable APK. Real device/LAN login, SecureStore lifecycle, native navigation/rendering, network restrictions and accessibility still need manual phone testing by the user. No browser/emulator/device automation, original-project access, commit or push is authorized or performed.

Next: manually preview the sample store on the user's Android phone, configure only the university API public URL, verify real login/inventory and staff permissions, then implement quantity-based sales with authoritative backend review/errors and idempotent retry behavior. Follow with customer due/payment workflows and purchasing. Final branding, Android application ID, EAS/signing and APK verification remain later work.


### Physical-phone Expo Go compatibility correction

The user's latest Play Store Expo Go rejected the SDK 58 foundation as requiring a newer client. Expo's SDK 58 transition instructions recommend SDK 57 for physical-phone Expo Go. The mobile package is aligned to SDK 57 with matching React/React Native and Expo modules, and mobile Metro resolves React from the mobile workspace to avoid mixing it with the web renderer. No design/backend/contract changes are part of this fix. After changing SDK, stop the old Metro process and restart with `npm run start --workspace @versity/mobile -- --clear`; then reopen Expo Go and scan the new QR. Device compatibility remains subject to manual confirmation; if it still fails, inspect the installed Expo Go version/supported SDK rather than assuming the latest store rollout is uniform.

After the SDK 57 correction, mobile typecheck, lint, dependency compatibility and Android export passed. Source-map inspection confirmed only the mobile React/React Native/expo-font entry sources are included for these modules. The web React version is unchanged. The user still needs to restart Metro and confirm the app on their phone.


### Development bundle repair — 22 October 2026

The phone's Metro request failed with HTTP 500 because the installed root `pretty-format@29.7.0` lacked its declared `build/index.js`. A development-mode export additionally exposed missing `ws@8.22.0` files. Restored both installed packages using the official same-version npm tarballs, without changing dependency versions. Android development-mode export now passes; production-only export was insufficient to catch HMR/development dependencies. Added `export:android:dev` to mobile scripts and the manual guide. Native rendering/device behavior remains manually verified by the user. No backend, contracts or web source changes were made.

### Native design refinement — 22 October 2026

The user asked for closer fidelity to the approved concept. `apps/mobile` now has static locally bundled Manrope fonts (OFL included), centred login composition, tonal cognac buttons, compact Home summary/actions/recent-sale rows, category icon tiles, inline inventory prices with a narrow/large-text fallback, a local sorting sheet and an active-tab underline. Native session/business behavior remains unchanged. Recent sales consume the existing read-only `/sales` contract under `sales.view`; sample records remain isolated. Home retains authoritative available-unit/customer-due metrics rather than inventing the concept's Money In/Out values. No posting workflow was added.

Mobile typecheck, lint, development export and production Android export passed. The running phone development bundle URL returned HTTP 200. Browser/emulator automation was not used; actual device rendering and precise visual fidelity still require the user's manual screenshots/review. API, web and contracts source files are unchanged by this refinement; no dependency/SDK upgrade, commit or push was performed.


### Real-workflow checkpoint — 22 October 2026

`docs/MOBILE-WORKFLOW.md` is the current continuation entry point: roadmap, exact checkpoint, API limitations, checks and next-chat resume prompt. Checkpoint 1 adds audited local `admin` Owner provisioning (credentials in root README), verified LAN public API configuration and reduced-motion-aware native screen/button animation. Existing accounts and business history are preserved. API/schema/contracts are unchanged. The local admin helper only accepts the university database on loopback port 5443 and refuses production. Phone login/rendering remains manual. Next coding task is phase 2a real Sales list and read-only invoice details. Note that actual `CreateSaleRequest` currently has no idempotency key; do not invent or promise sale POST retry safety.


### Sales/invoice reading — checkpoint 2a, 22 October 2026

The mobile Sales tab and native `/sale/[id]` details now consume the existing read-only contracts. Home rows link to invoices. Search/status filters are explicitly scoped to the server's up-to-50 results; invoice snapshots, nullable historical prices, meter rates, checkout-vs-current due, payment allocations and voided status are preserved. Sample data covers edge states without writing business data. Seven display tests and real API-client checks passed; rendering is still manually verified by the user. `docs/MOBILE-WORKFLOW.md` has the exact checkpoint, checks and manual acceptance guide. Next is phase 2b New Sale checkout; no sale/payment posting, PDF/email or void action was added by 2a. Backend/schema/contracts remain unchanged.


## 22 October update — separate Receive Stock prices

The user explicitly chose separate purchase price / unit and selling price / unit. Native `/receive-stock` now implements manual receipt entry/review/posting (checkpoint 4a) ahead of New Sale, reusing `unitCost` and new-product `defaultPrice`. Existing selling defaults remain read-only because the current receiving backend preserves product masters. Sample preview never posts. No backend/schema/contract/web or dependency change was required. Supplier payment and saved cost-history views are not included. Read the current [mobile workflow](MOBILE-WORKFLOW.md) for checks, limitations and manual acceptance; do not recreate this screen in the next chat.


## 22 October — live-only and New Sale checkpoint 2b

Explicit user instruction removed the sample mode entirely (login bypass, data fixtures, badges and runtime branches). Real authentication and bearer token are required. Native New Sale now uses live variant/customer search, unit quantities/prices, payment review, one explicit submission and authoritative saved invoice. Repeated rows retain their distinct prices but combine for stock validation. An uncertain response locks resubmission and provides invoice review, because the actual sale contract has no idempotency key. No backend/schema/contracts or dependency changes. Existing university database seed records were preserved. See the canonical workflow for tests, API runtime and remaining manual posting/device QA.


## 22 October — customer due payment checkpoint 3a

Native customer search/account history, paginated due customers/receipt ledger, AUTO/MANUAL due collection (including existing Opening Due), exact SecureStore request recovery and receipt details are implemented. Server UUID idempotency and actor-bound retry are preserved. Existing balances/contracts/business rules are unchanged. 15 payment/storage tests plus transport/read and bundle checks passed; current database has zero receipts, so no successful real receipt read/posting/device persistence is claimed. Next: phase 3b customer creation and initial Opening Due, as detailed in `MOBILE-WORKFLOW.md`. Live-only mode remains mandatory.


## 22 October — Add Customer / Opening Due checkpoint 3b

Native Add Customer and existing Add Old Due now use the current plain/atomic opening endpoints. Active/archived phone conflicts link their saved account. Initial Opening Due stays immutable, one per customer, distinct from sales and payment collection. Exact opening requests persist/retry with real server idempotency; plain-customer response uncertainty blocks repost and requires account review. Existing payment recovery storage format is preserved. Nine new and 15 regression tests plus code/bundle/mock/read checks passed. No actual contacts/debts were posted for tests; current DB has zero openings. Native/posting QA remains manual. Next phase 4b read directories; use `MOBILE-WORKFLOW.md` for full limits and current resume instructions.


## 23 October — supplier/container/purchase read checkpoint 4b

More now opens live Suppliers, Containers and Purchases with details and cross-links; Receive Stock success links its saved receipt. Original receipt quantities stay distinct from current available batch stock. Supplier history uses stored totals; absent purchase-line costs are not inferred. Documents show metadata only. Five focused tests, typecheck/lint, Android exports, mock transport and read-only actual data checks passed (4 suppliers/containers/receipts, 15 lines, no docs). API/contracts/web unchanged; no business records posted. LAN moved to 192.168.0.189: mobile-connect now keeps public EXPO_PUBLIC_STORE_SCOPE stable independently of the new API URL to preserve old pending-request identity for this same copy. Read current MOBILE-WORKFLOW.md for manual QA/limits and next phase 5a product/variant editing.


## 24 October — product/default selling-price and variant editing checkpoint 5a

Native product details now link explicit master edits and separate variant label edits using existing Inventory PATCH contracts/permissions. Blank price omits a change; no stock or historical Sale fields are sent. Before/after review and preflight stale checks are implemented, without claiming server revision/CAS protection. A lost PATCH response locks retry and can compare actual saved values without falsely attributing a write. Receive Stock refreshes saved master defaults while preserving entered costs/quantities. Nine new and eight purchase regression tests, code/bundle/mock/read checks passed; no actual master edits were posted by the agent, and device/PATCH QA remains manual. No backend/contracts/schema/web/dependency change. Next phase 5b1 Cashbook reads; see current MOBILE-WORKFLOW.md.


### 24 October — checkpoint 5b1 Cashbook read workflow

Continue from `docs/MOBILE-WORKFLOW.md`, now through 5b1. More → Cashbook is live: server-paged records/search/filters, authoritative active-only totals, date-only Sales, exact decimal formatting and permission-aware native source/manual-entry navigation. Manual entry create/void is not included. Numeric pagination is normalized at the mobile read boundary because live query-derived values arrived as strings; backend/contracts unchanged. Eight tests, typecheck/lint, both Android exports, phone bundle HTTP200 and read-only live checks passed. Only 2 sale-payment records exist; actual manual/void/receipt detail/device QA remains pending. Next: 5b2a manual financial posting with real idempotency and same-actor/store recovery, then separate voiding/admin work. No business writes, original-project access, browser/emulator automation, commit or push.


### 24 October — checkpoint 5b2a manual financial posting

Cashbook → Record or resume entry now implements Other Money In, Expense, Supplier Payment and Other Money Out through `/new-finance` and native `/new-finance/[type]` pages. Existing create permission, bearer/custom header, amount/category/date validation, ID-based relation preflight and real backend idempotency are reused. Final confirm combines business date/current Dhaka clock; one encrypted same-actor/store slot freezes payload/key/time before POST and survives navigation/restart when storage survives. Uncertainty and 409 retain the exact request, with explicit same-key retry; success opens the actual saved document ID. No void or automatic retry. Eleven new plus 23 existing payment/Cashbook tests/typecheck/lint/both exports/phone bundle/read-only relation checks passed. No actual financial POST/void/device testing; manual acceptance remains. No backend/contracts/schema/dependency changes. Next 5b2b: authorized manual-entry void review/reason with reread-after-uncertainty (no void idempotency key), then administration. Canonical current details: `docs/MOBILE-WORKFLOW.md`.


### 24 October — checkpoint 5b2b manual financial-entry voiding

Saved manual Cashbook documents now offer a permission-gated native Void action with required reason, review and explicit confirmation. Preflight rereads the actual entry; previously voided/changed records prevent blind posting. Existing POST/header/auth/reason contract and backend atomic active-only void/audit are preserved. No void idempotency key or automatic POST retry: errors/conflicts read saved status, uncertain/Active outcomes require explicit status check/review before another confirmation. Void metadata is always actual server history, not assumed current-user attribution. Creation recovery labels original-key retrieval of a voided entry as historical. Thirty-two relevant tests/typecheck/lint/both exports/phone bundle/read-only API checks passed. Local data has no manual entries, so no financial record was voided and device QA remains manual. Next 5c1: native Settings/store profile, preserving branding/colors and immutable documents; staff/account/Owner activity later. Canonical checkpoint: `docs/MOBILE-WORKFLOW.md`. No backend/contracts/schema/dependency/web/original-project changes, browser/device automation, commit or push.


### 24 October — checkpoint 5c1 native Settings/store profile

More → Settings now reads the shared live store profile; Owner can edit business contacts/name, invoice prefix/payment default and stock alert limits through before/after review and explicit PUT. All saved logo/favicon/accent/currency fields are preserved; sequence/id/private/unknown metadata are excluded. Current-settings preflight detects normal stale edits but is not CAS; uncertain saves offer only saved-value checking before another explicit edit. New Sale honors loaded default method once without overriding an explicit choice/review. Saved invoice numbers/totals remain; missing legacy store snapshots can fall back to current details. Twenty-one tests/typecheck/lint/both Android exports/phone bundle/read-only API checks passed. No actual PUT, credential change or device testing. Next 5c2: own Account/email/password using current self-service/session contracts; Staff management and Owner Activity separately. No branding/theme, backend/contracts/schema/dependency/web/original-project changes, browser/device automation, commit or push. Canonical continuation: `docs/MOBILE-WORKFLOW.md`.


### 24 October — checkpoint 5c2 own Account/email/password

More → Account / Settings → Your account & password now supports own-profile read, reviewed own-email PATCH and explicit password change. Name/username are read-only; no Staff-admin route is used. Email uncertainty reads current saved state; no auto PATCH. Password fields preserve whitespace, require 8 characters/matching confirmation, hide secrets in review and clear on submit/background/leaving/rejection. Only change-password bypasses generic401 logout: /me distinguishes wrong current password from real expiry. Success locally clears the token without calling global logout, since server sessionVersion already revokes prior sessions. Uncertainty clears secrets and asks manual sign-in without retry/probing. Pending financial request storage is preserved. Twenty-three relevant tests/typecheck/lint/both exports/phone bundle/read-only account checks passed. No real email/password/account mutation; preset admin credentials unchanged and device QA manual. Next5c3a: Owner Staff directory/create/edit/access with actual contracts; resets/deactivation/deletion/Activity separately. Canonical details: `docs/MOBILE-WORKFLOW.md`. No backend/contracts/schema/web/dependency/original-project change, automation, commit or push.


### 24 October — checkpoint5c3a Owner Staff directory/setup/access

Owner More→Staff now connects the actual directory, ID profiles, local search/status/pages and create/edit/access review/save. Shared presets/dependency closure and existing username/password/Owner validation are reused. Initial password is memory/in-flight only, hidden in review, cleared on submit/backgrounding; edit omits password/email/role and preserves saved active state. Stale full-PATCH preflight is not CAS. Create has no idempotency; uncertainty locks POST and uses username directory lookup without asserting password/creator identity or automatic retry/login. Twenty-four tests/typecheck/lint/both exports/phone bundle/read-only API checks passed. Actual directory has0 Staff; no real account/access/status/password mutation or device QA. Next5c3b: explicit Staff status and password-reset review/confirmation, then soft deletion/Owner Activity. No backend/contracts/schema/web/dependency/original-project changes, browser/device automation, commit or push. Current canonical checkpoint: `docs/MOBILE-WORKFLOW.md`.


### 24 October — checkpoint5c3b Staff status/password reset

Saved Owner Staff profiles now expose separate activate/deactivate/reset review/confirmation via `/staff-action/[id]`. Existing full Staff PATCH preserves identity/access; reset preserves active/inactive status and revokes sessions; activation never restores old revoked tokens. Preflight rereads actual ID/updatedAt without claiming CAS. Status errors read actual saved state with no automatic retry; reset errors never infer password success from updatedAt/profile and never retry/probe credentials. Passwords are hidden in review, memory/in-flight only, cleared on confirm/background/leaving. Twenty-five tests/typecheck/lint/both Android exports/phone bundle/read-only checks passed. Current directory has0 Staff and no real PATCH/status/password/account mutation or device QA occurred. Next5c3c: dedicated Owner Staff soft deletion, preserved relational history/username reservation and directory-based recovery; Owner Activity later. Canonical workflow: `docs/MOBILE-WORKFLOW.md`. No backend/contracts/schema/web/dependency/original-project change, browser/device automation, commit or push.
