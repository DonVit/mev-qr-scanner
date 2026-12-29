# mevqr

mevqr scans Moldovan SFS fiscal receipt QR codes on Android and iOS. It saves the receipt URL locally, shows the total and other QR metadata immediately, and reads line items from a hidden WebView for review in a sortable table.

## Run locally

Use Node.js 22.13 or newer and a phone with Expo Go that supports SDK 58.

```sh
npm ci
npm start
```

Open the development session on the phone, grant camera access, and scan an SFS receipt. Use a real QR code to check the camera, the receipt page, and the browser fallback.

### Run on an iPhone

For a quick local run, install Expo Go from the App Store, run `npm start` on a computer and scan the Expo QR code with the iPhone camera. Keep the phone and computer on a network that can reach the Expo tunnel.

To install a standalone iOS build, install and sign in to EAS CLI (`npm install -g eas-cli`, then `eas login`) and run:

```sh
npm run build:ios
```

The `preview` profile creates an internal iOS build. EAS will prompt for Apple signing credentials and device registration as needed; an Apple Developer account is required for an installable physical-device build. After the build finishes, open its install link on the registered iPhone. For App Store distribution, use an EAS production profile and the normal App Store submission process.

## Local backend

The Fastify API and PostgreSQL schema are in `backend/`. Start Docker Desktop, then run:

```sh
docker compose -f backend/compose.yaml up --build
```

The API is available at `http://localhost:3000`; `GET /ready` checks its database connection. Android emulators use `http://10.0.2.2:3000` by default and iOS simulators use `http://127.0.0.1:3000`. For a physical phone, create a root `.env` with `EXPO_PUBLIC_API_URL=http://<computer-lan-ip>:3000`, restart Expo, and make sure the phone can reach that address. Local receipt scans remain available if the API is offline; saved scans are sent after local storage, on app startup, and when the app returns to the foreground. Each install generates a stable random device UUID in AsyncStorage and sends it with a default platform name, OS version, and app version. This records which devices scanned each shared receipt; it is not authentication.

## Checks

```sh
npm run typecheck
npm run lint
npm test
```

## Requirements decisions

- The detailed [requirements](docs/requirements.md) and [design](docs/design.md) specify a WebView for the JavaScript-rendered receipt, AsyncStorage for scanned URLs, and a Scanner → Receipt stack.
- The scanner ignores unrelated QR codes and shows the validation alert for malformed links to the SFS receipt verifier.
- Expo Router uses the version paired with Expo SDK 58. The receipt index is sortable along with the other four columns.
- DOM extraction is tested against a synthetic table fixture. The selectors in `utils/extractReceiptData.js` still need confirmation against a live SFS receipt on a phone. The WebView uses its default user agent and offers a browser fallback if loading or parsing fails.
- The Kiro checklist reflects the exported project. Its completion marks do not establish what was present in this folder.
