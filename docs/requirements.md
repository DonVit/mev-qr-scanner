# Requirements — mevqr

## Context
The app scans QR codes printed on Moldovan fiscal receipts issued through the SFS MEV system. Each QR code contains a URL of the form:

```
https://mev.sfs.md/receipt-verifier/{fiscal-code}/{total}/{receipt-number}/{date}
```

Example: `https://mev.sfs.md/receipt-verifier/J702001462/1646.86/13366/2026-11-07`

The URL path itself encodes four key fields (fiscal code, total, receipt number, date). The full receipt line items are only available by loading the page, which is a JavaScript-rendered SPA that blocks plain HTTP fetches (403). The page must be rendered in a WebView; JavaScript injection is then used to extract line items from the rendered DOM.

---

## User Stories

### US-1 — QR Code Scanning
**As a user**, I want to point my camera at a receipt QR code so the app detects and reads it automatically.

**Acceptance Criteria:**
- AC-1.1: The app requests camera permission on first launch with a clear explanation.
- AC-1.2: If permission is denied, a prompt explains why it is needed and offers a button to open system settings.
- AC-1.3: The camera view is full-screen with a visible QR targeting overlay.
- AC-1.4: QR detection is automatic — no button tap required to trigger it.
- AC-1.5: Once a QR code is detected, the scanner locks to prevent duplicate triggers until the user returns to the scanner screen.

---

### US-2 — Receipt URL Validation
**As a user**, I want the app to silently ignore unrelated QR codes and alert me only when it cannot process a receipt.

**Acceptance Criteria:**
- AC-2.1: The scanned URL must use HTTPS on `sfs.md` or one of its subdomains, and match a supported receipt path such as `/receipt-verifier/{fiscal-code}/{total}/{receipt-number}/{date}`.
- AC-2.2: All four path segments must be present and non-empty; if not, an alert is shown: "Not a valid SFS receipt QR code."
- AC-2.3: After dismissing the alert, the scanner reactivates immediately.
- AC-2.4: If the URL is valid, the app proceeds to storage and navigation without any alert.

---

### US-3 — Metadata Extraction from URL
**As a user**, I want to see key receipt fields immediately, even before the page finishes loading.

**Acceptance Criteria:**
- AC-3.1: The following fields are parsed directly from the URL path segments:
  - **Fiscal code** (e.g. `J702001462`)
  - **Total amount** as a number (e.g. `1646.86`)
  - **Receipt number** (e.g. `13366`)
  - **Receipt date** in `YYYY-MM-DD` format (e.g. `2026-11-07`)
- AC-3.2: Currency is assumed to be MDL unless overridden by data extracted from the page.
- AC-3.3: These fields are shown in the receipt header immediately on navigation, before line items load.

---

### US-4 — Local Storage of Scanned Entries
**As a user**, I want the app to remember scanned receipts across sessions.

**Acceptance Criteria:**
- AC-4.1: On a successful scan, the full URL and timestamp are saved to AsyncStorage.
- AC-4.2: The entry is also added to the Redux store for the current session.
- AC-4.3: On app restart, saved entries are rehydrated from AsyncStorage into the Redux store.
- AC-4.4: Duplicate URLs are ignored (checked by URL equality before saving).
- AC-4.5: Each entry has: a UUID, the original URL, and an ISO 8601 timestamp of when it was scanned.

---

### US-5 — Receipt Page Loading (WebView)
**As a user**, I want the app to load and render the receipt page so I can see all line items.

**Acceptance Criteria:**
- AC-5.1: The receipt URL is loaded in a hidden WebView (`react-native-webview`).
- AC-5.2: A loading indicator with "Loading receipt…" is shown while the WebView renders.
- AC-5.3: Once the page is fully loaded, JavaScript is injected to extract receipt data from the rendered DOM.
- AC-5.4: If the WebView fails to load (timeout, network error), an error screen is shown with a "Back to Scanner" button and a secondary "Open in Browser" button that opens the URL with `Linking.openURL`.
- AC-5.5: Loading times out after 15 seconds; if the page has not loaded by then, the error screen is shown.

---

### US-6 — Receipt Line Items Parsing
**As a user**, I want all line items from the receipt extracted accurately.

**Acceptance Criteria:**
- AC-6.1: The JavaScript injection extracts an array of items, each with:
  - `name` (string)
  - `qty` (number)
  - `unitPrice` (number)
  - `total` (number)
  - `vatRate` (number, optional — percentage, e.g. `20`)
- AC-6.2: The injection also extracts, if present in the DOM: merchant name, merchant address, subtotal, VAT amount, grand total.
- AC-6.3: If the injection returns zero items (parse failure), the app shows "Could not extract receipt items" with the "Open in Browser" fallback button.
- AC-6.4: Amounts handle both comma (`12,50`) and dot (`12.50`) decimal separators.
- AC-6.5: The WebView is hidden from the user at all times; it is used only as a data extraction mechanism.

---

### US-7 — Sortable Receipt Table
**As a user**, I want to view the receipt items in a table and sort them by any column.

**Acceptance Criteria:**
- AC-7.1: Items are displayed in a table with columns: `#`, `Name`, `Qty`, `Unit Price`, `Total`.
- AC-7.2: Tapping a column header sorts the table ascending by that column.
- AC-7.3: Tapping the same header again sorts descending.
- AC-7.4: Tapping the same header a third time resets to original receipt order.
- AC-7.5: The active sort column header is visually highlighted with a directional arrow (↑ / ↓).
- AC-7.6: A summary row at the bottom of the table shows: Subtotal, VAT/Tax, Total — when available.
- AC-7.7: A receipt header above the table shows: fiscal code, receipt number, date, merchant name, and total amount sourced from the URL/DOM.

---

### US-8 — Navigation
**As a user**, I want clear navigation between screens.

**Acceptance Criteria:**
- AC-8.1: After viewing a receipt, a "Scan Another Receipt" button navigates back to the scanner.
- AC-8.2: The OS back button/gesture from the receipt screen also returns to the scanner.
- AC-8.3: The scanner is ready to scan immediately upon returning to it.
- AC-8.4: The app stack is: Scanner (root) → Receipt Detail (pushed). There is no tab bar in v1.
