# Android security push — new university setup

Updated 24 October 2026. Code is implemented; external Expo/Firebase configuration, APK installation and real delivery acceptance are pending. Do not reuse Afia projects, keys, databases or deployments.

## What already works

Owner and Staff share the same policy: each successful login replaces that account's previous session, including browser logins. Invalid credentials do not evict anyone. The API rejects the old token on its next request. The foreground Android app checks every 10 seconds and immediately on resume; the web checks every 10 seconds/focus. Offline clients learn the result when they reconnect. Pending financial request records are preserved. An already-authorized request may complete during a takeover; stock/payment rules remain authoritative.

If the old session registered push permission and its Expo token, a new login sends an account-security notification through Expo/FCM after committing revocation. Push delivery is best effort; there is currently no delivery receipt worker or retry queue. A push failure cannot restore the old session or fail the new login. Closed processes cannot erase their SecureStore immediately: server access is already revoked, and local cleanup occurs when the app runs again. Delayed notification data is checked against account and session version; the app checks `/auth/me` before signing out. Force-stop, disabled channels/permission, battery restrictions and no connectivity can prevent/delay Android display.

This is one active login, not hardware identity verification. Browser tabs sharing the same cookie are the same login. Copied bearer credentials are not cryptographically bound to hardware.

## 1. Create your own Expo project

1. Open [Expo](https://expo.dev/) manually, create/sign into your own account, create a project for this university app (suggested slug: `versity-business-management`). No cloud build or paid action has been started by the agent.
2. Copy its **Project ID (UUID)** from project settings. This is public configuration; it is not an account password/token.
3. In ignored `apps/mobile/.env`, keep existing API/store-scope entries, add `EXPO_PUBLIC_EAS_PROJECT_ID=<the UUID>` and `ANDROID_PACKAGE=com.versity.businessmanagement`. The Android package is a suggested technical identifier, not final branding. Decide it before Firebase registration; it must match exactly everywhere.
4. In the university backend's ignored root `.env`, add `EXPO_PUSH_PROJECT_ID=<same UUID>`. Restart only this API after editing. If Expo enhanced push security is enabled, set its access token in backend `EXPO_PUSH_ACCESS_TOKEN` only. Never use an `EXPO_PUBLIC_` variable for an access token/private key.

## 2. Create Firebase and register Android

1. Open [Firebase Console](https://console.firebase.google.com/) manually and create a **new university project**. Analytics is optional for this feature.
2. Add an Android app with the exact package above; download its `google-services.json` to `apps/mobile/google-services.json`. This ignored client configuration is different from a private service-account key.
3. Follow [Expo's FCM v1 credentials guide](https://docs.expo.dev/push-notifications/fcm-credentials/) to enable Firebase Cloud Messaging API v1, create/download the service-account credentials, and upload that key into **this Expo project's Android FCM v1 credentials** using EAS. Keep the private key outside this repository; never paste it into chat, commit it or embed it in the APK.
4. Use the same Firebase Android app and FCM v1 project. A mismatch can produce sender/credential errors even if login works.

## 3. Prepare cloud build configuration

From this repository root, enter `apps/mobile`, then log into your own Expo account:

```sh
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest project:info
npx eas-cli@latest credentials --platform android
```

Verify the project displayed matches the UUID above. The credentials command lets you upload/manage FCM v1 credentials. Do not select any existing Afia project. `app.config.ts` reads the UUID dynamically; keep it in your local environment and in the EAS development environment as a plain-text `EXPO_PUBLIC_EAS_PROJECT_ID`. Set `ANDROID_PACKAGE` there too.

Create an EAS **file** environment variable named `GOOGLE_SERVICES_JSON` from your downloaded client JSON (development environment), or follow the official [EAS environment-variable guide](https://docs.expo.dev/eas/environment-variables/) to make that file available to the cloud build. The ignored local file alone will not be included in a Git-based cloud build. `app.config.ts` accepts either the EAS file-variable path or local `./google-services.json`.

Native dependencies `expo-notifications` and `expo-dev-client` match SDK 57. `eas.json` has development and preview APK profiles. No Android native directory was generated/edited manually, no existing dependency was deliberately upgraded, and no build has been submitted.

## 4. Build/install manually when ready

```sh
npx eas-cli@latest build --platform android --profile development
```

This starts a cloud build under your Expo account; review any quota/pricing prompt first. Open the resulting APK link on your physical Android phone and install it. This is your app's development build, separate from Expo Go. Start the local server from repository root:

```sh
npm exec --workspace @versity/mobile -- expo start --dev-client --clear
```

The computer API must be running on port 3100 and reachable over the same Wi-Fi. Current API URL is `http://192.168.0.189:3100/api`; use `npm run mobile:connect` if your Wi-Fi changes and preserve the existing store scope for pending-request recovery. Restart Metro after changing public environment variables. Opening this project in Expo Go still supports foreground session checks, but **remote push will not work there** ([SDK 57 notification docs](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/)).

For an eventual standalone `preview` release APK, configure an independently hosted **HTTPS university API** first: this app intentionally rejects HTTP in release. The development APK uses Metro/LAN for now. No backend hosting/deployment is performed by this guide.

## 5. Enable and manually accept the behavior

1. Phone A: sign in → Your account → Account security alerts → Enable / check notifications → allow Android permission. The panel must report enabled. Check Android channel settings if permission was previously denied. Tokens are not displayed or logged.
2. Leave A open; sign in with the same account on phone B or the web. A must show the reason and return to login within the next successful check (about 10 seconds), or sooner if a push triggers verification. B remains signed in. Repeat for a real Staff account only when the Owner intends that login.
3. Sign in again on A, enable/check alerts, close/background it normally; log in on B. Confirm A's notification tray message. Tap/open A and verify it requires login. Do not Android force-stop it for the normal delivery test.
4. Test rejected passwords: they must leave the existing session usable. Test a delayed old notification after signing in again: it must not sign out the newer session. Logging out with an old token must not revoke the latest session.
5. Use intended account activity only; do not create/delete sample Staff or post sales/payments to test this. Record actual devices/build IDs/results in `docs/MOBILE-WORKFLOW.md`.

## Troubleshooting

- Expo Go message: install the development APK; Play Store Expo Go upgrades cannot add this app's FCM configuration.
- “Expo/Firebase setup required”: ensure project UUID is present when Metro/build config is evaluated; restart Metro.
- API says configuration required (503): backend `EXPO_PUSH_PROJECT_ID` is absent; add the matching project UUID and restart the university API.
- Push registration fails: check Firebase package, JSON file availability in EAS, FCM v1 service account and Android permission. Registration failure does not disable server session enforcement.
- Notification was accepted but never displayed: acceptance is not delivery proof. See [Expo push sending/receipts](https://docs.expo.dev/push-notifications/sending-notifications/), Android network/battery/channel settings. Receipt monitoring/retry is a future operational improvement; it is not implemented.

Never share account passwords, FCM private keys or Expo access tokens in chat. Public Expo/Firebase project IDs and Android package are enough to continue configuration assistance.
