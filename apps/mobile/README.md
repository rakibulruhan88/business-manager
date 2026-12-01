# Versity Android app

Native React Native + Expo / TypeScript client with independent native layouts, light surfaces with a blue primary, subtle gradients, local Manrope fonts and reduced-motion support. No WebView.

**Live-only:** real sign-in and API data are required. No demo/sample mode, account bypass or data fallback exists. Existing university database seed records have not been deleted. Continue from [the current workflow](../../docs/MOBILE-WORKFLOW.md).

## Run on your phone

From the repository root, make sure this university copy’s API/database are running. Reuse existing services. If API 3100 is stopped, run `npm run start --workspace @versity/api` in a separate terminal. Never connect to original Afia.

```sh
npm run mobile:connect
npm run start --workspace @versity/mobile
```

Keep phone/computer on the same reachable Wi-Fi and scan using SDK-compatible Expo Go (SDK 58). Sign in with the local credentials documented in the root README. Mobile `.env` contains only `EXPO_PUBLIC_API_URL`; never copy root credentials into the bundle. Restart Expo after changing it. Release needs a reachable HTTPS API. No APK or production deployment exists yet.

## Connected workflows

- Secure bearer login/session restoration, current access refresh, expiration and server sign-out.
- Real overview, recent sales, inventory search/category/sort, textual variants and separate batches.
- Sales search/status filtering and saved invoice details, including nullable historical prices, current paid/due, original checkout snapshots and later payment allocations.
- **New Sale:** Home/Sales → New sale → variants/integer quantity/unit selling price → customer/payment → review → confirm → saved invoice. Defaults prefill; overrides affect this sale only. Repeated variant rows stay separate but quantities combine for stock validation. Backend stock/accounting/totals are authoritative. Amounts received beyond invoice total become change, not old-due payment.
- **Receive Stock:** Home/More → Receive stock → products/variants/quantity/purchase price → supplier/receipt/batch/date → review → confirm. Separate selling default is saved for new products. Existing selling defaults remain read-only and unchanged. Receiving does not create a supplier payment.

Final confirmations write real business records. The agent does not create disposable sales/receipts to test UI. Draft totals are estimates; success uses saved API records.

Stock/sale POSTs are never retried automatically. Network/timeout/5xx uncertainty keeps the draft and locks posting; review actual receipts/invoices before creating another transaction. A missing search result does not prove rollback. Drafts remain only in memory; Back asks before discarding, but app termination or lost authentication/access can remove them.

Read screens refresh on focus after posting. Customers, account history, due-payment allocation and saved receipts are connected. Add Customer and initial Opening Due creation are now connected. Supplier/container/purchase read directories are connected; explicit product/default selling-price editing is connected; per-line purchase cost history, administration and invoice sharing/email remain pending. All native visual/keyboard/back/background and successful posting acceptance is manual.

## Checks

```sh
npm run typecheck --workspace @versity/mobile
npm run lint --workspace @versity/mobile
npm run test:sales --workspace @versity/mobile
npm run test:purchases --workspace @versity/mobile
npm run test:checkout --workspace @versity/mobile
npm run test:payments --workspace @versity/mobile
npm run test:customers --workspace @versity/mobile
npm run test:purchasing --workspace @versity/mobile
npm run test:product-edit --workspace @versity/mobile
npm run export:android:dev --workspace @versity/mobile
npm run export:android --workspace @versity/mobile
```

The previous 25 domain/display tests and 15 new payment/storage tests passed at their respective checkpoints; payment transport/read and Android bundle checks also passed. Development bundles are checked separately because production exports omit HMR dependencies. See the canonical workflow for exact results and pending manual QA. No browser/emulator automation is authorized.


## Customer due payments

Customers opens live account totals, existing Opening Due and paginated invoice/payment history. Home → Receive payment / More → Customer payments shows paginated due customers and receipts. Choose Pay old due first or manually split against actual invoices/Opening Due, review, then explicitly confirm. This writes a real payment only; there is no test mode or advance credit.

Before posting, the exact payment is stored using existing SecureStore and the server’s real idempotency key. If connection fails, use Retry same payment. To resume after leaving/restarting, return to the same customer with the same account; Check saved payment remains available at zero due. Keep the API URL unchanged while resolving a saved request. Do not collect another payment just because a response was lost. Uninstall/storage loss is not protected; review server receipts first. Native persistence/UUID and successful posting still require manual phone acceptance.

Receipt details preserve saved before/after balances and show actual allocations; legacy payments retain unknown receipt identity. Current database has no due-payment receipts, so live successful receipt reads/posting were not tested by the agent. Customer creation and initial Opening Due are connected; receipt reversal/PDF/share remain pending.


## Add Customer and Opening Due — checkpoint 3b

Customers → Add Customer enters contact details and, with permission, optional initial Opening Due. Existing account → Add Old Due records its one initial balance. Review amount and Balance Date before confirming: an initial Opening Due cannot be edited/deleted here and does not create sales, stock or received money. Continue to receive payment only opens the separate collection workflow.

Supplied phones are checked against existing accounts; structured phone conflicts link the real active/archived account without restoring or overwriting it. Phone is optional; matching names do not prove identity.

Opening requests are stored before posting and exact retries use the existing server idempotency. Resume new customer+opening from Add Customer; resume existing opening from the same account’s Check saved Opening Due request. Plain customer creation has no server retry key: an uncertain result stays locked for account lookup. Explicitly clear its local request only after checking saved accounts; another creation may duplicate a contact. Native persistence and real posting remain manual tests. The agent created no test contacts or debts; the latest database has no opening records.

Nine customer/opening tests and all 15 payment/storage regression tests passed, alongside typecheck/lint, mock transport/read checks and Android exports. Supplier/container/purchase directories are now connected; explicit product editing is now connected; next is the live Cashbook read workflow. Corrections and administration remain later work.


## Suppliers, Containers and Purchases — checkpoint 4b

More now opens live searchable directories and details. Supplier history shows saved purchase values/statuses and shipments; payment amounts require finance access and do not imply supplier payable. Purchases show original receipt quantities/variants and link their container. Container summary shows current available stock and exact-batch variants from bounded inventory results. Receive Stock success opens the saved receipt. Source files currently show metadata only; viewer/share and saved per-line purchase costs remain future work. Directory screens do not post or reverse records.

On 23 October the LAN address changed to `192.168.0.189`. Run mobile:connect after Wi-Fi changes and restart Expo. It now preserves optional public `EXPO_PUBLIC_STORE_SCOPE` separately from API URL, keeping old pending payment/customer requests attached to this same store across IP changes. Do not reuse that scope for another store. No secret is stored in either public value. Native recovery/visual acceptance remains manual.

Five identity/batch-display tests, typecheck/lint, Android exports, mock transport and read-only live checks (4 suppliers, 4 containers, 4 receipts/15 lines) passed. No source documents exist in the current database; no business records were written for verification.


## Product & variant edits — checkpoint 5a

Inventory → product → Edit product & selling price edits the saved master. Variant cards offer Edit variant label. Both require inventory management permission. Review before saving; blank price keeps its saved value, while clearing name/category/description follows existing backend rules. No stock quantity, Meter, receipt cost or past Sale snapshot is changed by these PATCH requests.

Current master details are checked before save, but the server has no revision token, so this is not guaranteed concurrent-edit protection. An uncertain PATCH is never retried automatically: Check current saved values may show Saved values match without claiming who wrote them. Otherwise inspect/reload current state before making a new explicit edit. Drafts stay in memory only. Receive Stock refreshes selected master defaults before Continue without changing draft costs or quantities.

Nine new edit/integration tests plus eight purchase-draft regressions, typecheck/lint, Android exports and mock/read-only API checks passed. No actual products were edited for tests; native rendering and intended live save/refresh still need manual acceptance. Cashbook reading is implemented in checkpoint 5b1 below. Product archive, stock adjustment and administration remain separate work; financial posting is covered below.


## Cashbook reading — checkpoint 5b1

More → Cashbook reads live records and authoritative summary with 20-row server pagination, search, direction/date/type/method/status filters and Dhaka date-times. Totals cover all matching active records and exclude voids; Net Money is not balance/profit. Sales responds only to dates and includes unpaid sales. Breakdown uses actual server figures, with exact decimal formatting. Known source records open native invoice/account/receipt/manual entry details under their own permissions; no arbitrary external URL is opened.

`npm run test:cashbook --workspace @versity/mobile` covers 8 exact-amount, date/filter, source-routing and HTTP-pagination cases. Typecheck/lint, both Android exports, served phone bundle and read-only live API checks passed. Current ledger has 2 sale payments, no manual entries/voids/receipts; device visuals, multiple populated pages, access changes and real detail states need manual testing. No financial records were posted. Manual Cashbook posting is implemented in checkpoint 5b2a below; manual-entry voiding is covered below; administration remains separate.


## Manual money movement — checkpoint 5b2a

Cashbook → Record or resume entry → choose Other Money In, Expense, Supplier Payment or Other Money Out → fill in fields → Review entry → Confirm & save entry. This posts to the real store. Use this only for an intended real movement; no test money is posted by the agent. Other Money In does not collect customer due; Supplier Payment does not receive stock or calculate payable. Expense category Other needs a note. Supplier links use actual IDs with live preflight checks.

A same-actor/store SecureStore slot retains the exact request across all entry types before any POST. After uncertain results, use Retry same entry; the original UUID, amount, links and Dhaka timestamp are preserved. A 409 conflict keeps the request and requires reviewing Cashbook; it never starts a new reference. A storage error blocks posting. Saved documents show actual Entry IDs. Phone cleanup failure is shown and recoverable through the same request. Unsubmitted fields are memory-only; storage loss/uninstall is not protected.

11 new finance tests plus 23 existing payment/Cashbook tests, typecheck/lint, both Android exports and phone bundle HTTP200 passed. Read-only API verification covered 4 suppliers/purchases/active containers. Actual financial POST, native rendering and SecureStore restart/access recovery remain manual QA. The palette/animation, backend/contracts and business rules are unchanged. Manual-entry voiding is implemented in checkpoint 5b2b below; administration follows.


## Void a manual financial entry — checkpoint 5b2b

Open Cashbook → saved manual entry → Void this entry → write the required reason → Review void → Confirm void. This requires `finance.void`. The original amount, document and creator remain in history; the saved void actor/reason/time are displayed. Active totals exclude the movement. This does not refund money, receive/reverse stock, change customer due or alter Sales. Sale payments and customer receipts cannot be voided through this manual-entry action.

The store state is read again before posting. After a lost response/conflict, the app checks saved state; if still unconfirmed, use Check saved entry status. This button sends no void request. A current Active read does not prove the earlier request failed, so the app requires another review/explicit confirmation. No automatic retry or fake idempotency key is used. Unsaved reason/review live only on this screen; after restart/expiry, reopen the same entry and check its current status. An already-voided entry shows its actual stored audit, including another actor's correction, without replacing the reason.

13 new void tests plus 19 Cashbook/financial recovery tests, typecheck/lint, both Android exports and phone bundle HTTP200 passed. Actual live API reads still show no manual financial entries, so no real void was performed. Native rendering and an intended real correction/access/network resilience remain manual QA. Next: Settings/store profile; staff/account management and Owner activity afterward. Backend/contracts/business rules and palette are unchanged.


## Store settings — checkpoint 5c1

More → Settings reads the real shared store profile for signed-in users. Owner → Edit store settings offers Business, Sales and Stock alert fields, followed by before/after review and explicit save. Logo/favicon/brand accent/currency are retained; the app's theme and name are not redesigned. Units/Meter limits do not change stock. Invoice prefix applies to new numbering without resetting its sequence. Saved numbers and totals remain; older documents with missing store snapshots can use current contact/header details.

Saving first checks current settings, but the API has no revision token, so simultaneous updates cannot be fully prevented. After an uncertain PUT, Check saved settings sends only GET; matching values are shown without claiming who wrote them. Reload/edit explicitly discards the local draft and rereads current values; it does not undo a save. Drafts do not survive restart/session loss. Staff have read-only store settings; own Account/password is connected below; Staff administration follows separately.

New Sale now initializes from the saved payment default once, while preserving an explicit choice or prepared review. If loading the default fails, select a method explicitly or retry before review. 11 settings tests plus 10 checkout tests, typecheck/lint, both Android exports and phone bundle HTTP200 passed. Live verification read settings and 2 invoices only; no store setting was updated. Real Owner save, Staff access and native visual/network QA remain manual. Own Account/email/password is implemented in checkpoint 5c2 below.


## Your account & password — checkpoint 5c2

More → Account or Settings → Your account & password reads your real own profile for Owner/Staff. Edit login email → review → confirm updates only your account email, separate from store contact email. Name/username are read-only. Blank removes the email only when a username is available. An uncertain email result offers saved-email checking; no automatic retry. Account display refresh preserves role/access.

Change password → current/new/confirm → Review password change → Confirm. Use at least 8 characters; spaces are preserved. Passwords are hidden by default, never shown in review, never written to app storage, and cleared on submit/background/leaving/server rejection. Wrong-current-password401 checks the session before deciding to log out. Success revokes prior sessions on the server and clears this phone's session so you sign in again. An uncertain result clears fields and requires manual sign-in; no automatic retry/login or password probing. Existing pending financial requests remain stored for the same user/store after sign-in. No admin credential was changed by the agent.

12 new Account tests plus 11 financial recovery regressions, typecheck/lint, both Android exports and phone bundle HTTP200 passed. Live verification read own profile/me only; no email PATCH/password POST/logout/account mutation. Actual own email/password operations, role variants, session revocation and native/autofill/keyboard/network QA remain manual. Next: Owner Staff directory/create/edit/access; resets/deactivation/deletion/Activity separately.


## Owner Staff setup — checkpoint 5c3a

More → Staff opens the real Owner-only directory with local search/status filters/pages and saved account/access details. Add Staff → Identity/Access → Review → Confirm creates an Active Staff account with the selected shared presets/permissions. Required viewing permissions are included and identified. No business access is selected by default. Existing Staff can edit name/username/access while preserving saved active/inactive status; password and email are not part of that update. Owner accounts are excluded.

Initial password needs at least8 characters and at most72 UTF-8 bytes, with matching confirmation. It is hidden in review, cleared on submit/backgrounding and never stored, logged or verified through automatic login. Password reset and activation/deactivation are covered below; deletion remains separate. Staff create has no idempotency: uncertain creation locks another POST and looks up the reviewed username. A found account is not proof its password matches; a missing result is not proof of rollback. Do not create another account without inspecting saved Staff. Drafts/uncertainty marker are memory-only. Pre-save stale checks are not server CAS.

12 new Staff tests plus12 Account tests, typecheck/lint, both Android exports and phone bundle HTTP200 passed. Live directory has0 Staff records; no sample user or real POST/PATCH was made. Actual creation/login/permission changes and native/access/network QA remain manual. Staff status/password-reset flows are implemented in checkpoint5c3b below; soft deletion and Owner Activity follow. Theme, backend/contracts and business rules are preserved.


## Staff status & password reset — checkpoint5c3b

Owner → More → Staff → saved profile → Activate/Deactivate or Reset Staff password → Review → Confirm. Status changes keep name/username/access and omit password. Reset keeps current status, including Inactive, and revokes prior sessions. Deactivation stops sign-in/revokes old sessions; activation requires fresh sign-in and does not restore old tokens. No Owner account can be targeted.

Reset requires a fresh new password/confirmation, at least8 characters and at most72 UTF-8 bytes. Secrets are hidden in review and cleared on confirm/background/leaving, never stored/logged/retried or tested through login. A lost reset response cannot be verified by the profile's updated time. Inspect profile only, then make any new reset as a separate explicit choice with fresh password entry. Status uncertainty can read actual saved status, with no automatic PATCH; a new attempt requires reload/review. Preflight stale checks are not server CAS.

13 new action tests plus12 Staff regressions, typecheck/lint, both Android exports and phone bundle HTTP200 passed. Read-only directory remains empty; no real status/password/account mutation was sent. Actual Staff login/revocation/reset and native/access/network testing remain manual. Next: dedicated soft-delete review preserving business history and reserved username, then Owner Activity.
