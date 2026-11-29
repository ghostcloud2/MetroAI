# Firebase operations data

MetroAI uses Firebase Authentication to sign in named operator accounts and pre-provisioned kiosk accounts. Firestore Security Rules check both the custom claims on the Firebase ID token and the current membership document. The station registry drives kiosk enrollment and is independent of the verified passenger routing dataset.

## Roles and records

| Role | Access |
| --- | --- |
| `tenant-admin` | Read stations, add or edit stations, draft and publish announcements, handle assistance, and read feedback within the assigned organisation |
| `operator` | Read stations and draft or publish announcements, handle assistance, and read feedback within the assigned organisation |
| `kiosk` | Read its own station record and the published passenger notices for its station and organisation, submit assistance requests and feedback from its own device |

| Path | Contents |
| --- | --- |
| `tenants/{tenantId}/members/{uid}` | Privileged assignment with `active`, `role` and, for kiosks, `stationId` |
| `tenants/{tenantId}/stations/{stationId}` | Display label, kiosk activation status and revision fields |
| `tenants/{tenantId}/announcements/{id}` | Staff-authored text, station scope, publication state and revision fields |
| `tenants/{tenantId}/notices/{id}` | Published projection containing title, body, station scope and server update time |
| `tenants/{tenantId}/assistance/{uid}` | One request slot per kiosk with fixed category, station, status and server time |
| `tenants/{tenantId}/feedback/{uid}` | Device-level Helpful and total counters, last submission nonce, station and update time |

A station scope of the empty string means all enrolled kiosks in that organisation. Kiosks receive only published projections with no staff UIDs. Publishing or withdrawing updates the private record and public projection in one transaction. Station and announcement updates require the last known revision and save the authenticating UID and server time. The dashboard shows the 100 most recently updated records per collection. Kiosks subscribe to as many as 25 current notices.

Enrolled kiosks can submit one open assistance request and read its state. Staff acknowledge and resolve requests from the tenant queue. A device may open a new request after the previous one is resolved and at least 60 seconds have elapsed since submission. Feedback increments a device counter at most once in 30 seconds. The dashboard totals the 100 most recently updated device records. These counters count submissions, without identifying passengers. Resolve open requests before changing a kiosk’s station assignment.

Browser clients can read their own membership record. Provisioning and membership changes require privileged administrative access. Browser access to Cloud Storage is denied until there is an approved asset-upload and floor-plan workflow. All fields are rendered as text. Announcements are operator-authored and should be withdrawn by setting them back to Draft when they expire.

## Configure and enroll

1. Create an authorised Firebase project, register a web app and enable the Email/Password provider. Use a project designated for this environment and deploy the Firestore rules and indexes. If Cloud Storage has been provisioned, deploy its deny-by-default rules too.
2. Fill in `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID` before building Vite. These values identify the browser Firebase app. Keep server credentials in Application Default Credentials outside the repository and set `FIREBASE_PROJECT_ID` to the matching project.
3. Create named users through your administrative Firebase account. With the Admin SDK, call `setCustomUserClaims(uid, { tenantId, role })` for staff. For kiosk users include `stationId`. Use lowercase IDs with letters, digits and hyphens, up to 64 characters.
4. With the Admin SDK or Firebase console, create `tenants/{tenantId}/members/{uid}` with `active: true` and `role` equal to the claim. For a kiosk add the same `stationId` to that membership. A tenant administrator signs in at `/operator` and registers the station as active before enrollment.
5. On the actual managed kiosk, open `/operator/kiosk`, sign in using that hardware's account, and return to the passenger application. The device session is stored in the dedicated kiosk browser profile. Operator sessions use separate, tab-session storage. Verify the kiosk station banner and published notice before use.
6. To revoke access, set the membership’s `active` to `false`, revoke refresh tokens in Firebase Auth and sign the device out or clear its managed profile. Deactivating the station removes notice and voice access for its kiosks. Existing voice connections are bounded by the server session lifetime.

Use the Admin SDK only in a privileged environment. Never insert account passwords, ID tokens or service-account JSON into client files, browser environment variables or repository history. Firebase authorises write operations through the deployed rules, so deploy the rules before granting access to end users. [Firebase custom claims](https://firebase.google.com/docs/auth/admin/custom-claims) · [Firestore Security Rules](https://firebase.google.com/docs/firestore/security/get-started)

```sh
npx firebase-tools@15 deploy --project YOUR_APPROVED_PROJECT --only firestore
npx firebase-tools@15 deploy --project YOUR_APPROVED_PROJECT --only storage
```

## Emulator verification

The Firebase suite uses demo data in a loopback-only emulator project. Install Node.js 22.12+ and Java 21+, then run:

```sh
npx firebase-tools@15 emulators:exec --project demo-metroai --only firestore,storage 'npx vitest run --config vitest.firebase.config.ts'
npx firebase-tools@15 emulators:exec --project demo-metroai --only auth,firestore 'npx playwright test --config playwright.firebase.config.ts'
```

The browser test creates temporary emulator-only users, enrolls a kiosk, and checks notice delivery and withdrawal, station assistance acknowledgement and resolution, and an actual feedback increment. Install the Playwright Chromium browser or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to a compatible installed Chromium.

## Local operator preview

The Firebase Emulator Suite can back operator sign-in, kiosk enrollment, notices, assistance and feedback on the same computer as the browser. Use a local Vite session or a dedicated browser build for the Node preview. The emulator bundle enables Firebase only on `localhost`, `127.0.0.1` or `[::1]` with project ID `demo-metroai`. Operator and kiosk sessions from this build use separate browser storage from normal Firebase sessions.

```sh
npx firebase-tools@15 emulators:start --project demo-metroai --only auth,firestore
```

In a second terminal, set temporary credentials through shell variables. The script only seeds the specified local demo project. It uses reserved demo account IDs and creates the Msheireb station record if it is missing.

```bash
export METROAI_DEMO_OPERATOR_EMAIL=operator@example.test
export METROAI_DEMO_KIOSK_EMAIL=kiosk@example.test
read -rs -p 'Temporary operator password (12+ characters): ' METROAI_DEMO_OPERATOR_PASSWORD
printf '\n'
read -rs -p 'Different temporary kiosk password (12+ characters): ' METROAI_DEMO_KIOSK_PASSWORD
printf '\n'
export METROAI_DEMO_OPERATOR_PASSWORD METROAI_DEMO_KIOSK_PASSWORD

METROAI_DEMO_SEED=1 FIREBASE_PROJECT_ID=demo-metroai \
  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8089 \
  node --import tsx scripts/seed-firebase-demo.ts

unset METROAI_DEMO_OPERATOR_PASSWORD METROAI_DEMO_KIOSK_PASSWORD
```

Build the local browser bundle and serve it with Node. Leave the real Firebase server credentials unconfigured for this preview. Use the same `VITE_` settings with `npm run dev` to use Vite directly.

```sh
VITE_USE_FIREBASE_EMULATORS=true VITE_FIREBASE_PROJECT_ID=demo-metroai \
  VITE_FIREBASE_API_KEY=demo-api-key VITE_FIREBASE_APP_ID=demo-metroai \
  VITE_FIREBASE_AUTH_DOMAIN=demo-metroai.firebaseapp.com npm run build
HOST=127.0.0.1 PORT=3000 node --import tsx server/index.ts
```

Open `http://127.0.0.1:3000/operator` for staff sign-in and `http://127.0.0.1:3000/operator/kiosk` to enroll the browser as a kiosk. A browser on another machine cannot reach the local emulator endpoints through a preview link. Keep both emulator ports on loopback and rebuild with the approved project configuration before a deployment.

The shipped slice covers station activation, kiosk enrollment, notice delivery, assistance requests and kiosk feedback. Master administration, self-serve organisation provisioning, email allowlist workflows, knowledge management, historical audit, metrics, subscriptions and feature entitlement administration are pending.
