# mevqr

mevqr scans Moldovan SFS fiscal receipt QR codes on Android and iOS. It saves the receipt URL locally, shows the total and other QR metadata immediately, and reads line items from a hidden WebView for review in a sortable table.

## Run locally

Use Node.js 22.13 or newer and a phone with Expo Go that supports SDK 58.

```sh
npm ci
npm start
```

Open the development session on the phone, grant camera access, and scan an SFS receipt. Use a real QR code to check the camera, the receipt page, and the browser fallback.

## Checks

```sh
npm run typecheck
npm run lint
npm test
```

## Requirements decisions

- The detailed requirements and design specify a WebView for the JavaScript-rendered receipt, AsyncStorage for scanned URLs, and a Scanner → Receipt stack.
- The scanner ignores unrelated QR codes and shows the validation alert for malformed links to the SFS receipt verifier.
- Expo Router uses the version paired with Expo SDK 58. The receipt index is sortable along with the other four columns.
- DOM extraction is tested against a synthetic table fixture. The selectors in `utils/extractReceiptData.js` still need confirmation against a live SFS receipt on a phone. The WebView uses its default user agent and offers a browser fallback if loading or parsing fails.
- The Kiro checklist reflects the exported project. Its completion marks do not establish what was present in this folder.
