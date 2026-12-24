# Design — mevqr

## Architecture Overview

```
Scanner Screen
  └─ QRScanner component (expo-camera)
       └─ on valid scan → dispatch addEntry → save to AsyncStorage → navigate to Receipt Screen

Receipt Screen
  ├─ ReceiptHeader  (data from URL path params — instant)
  ├─ HiddenWebView  (react-native-webview — loads page, injects JS, posts data back)
  ├─ LoadingOverlay (shown while WebView loads)
  └─ ReceiptTable   (shown once data arrives)
       └─ SortableHeader (per column)
```

---

## URL Parsing

The URL encodes four fields in fixed path positions:

```
https://mev.sfs.md/receipt-verifier/<fiscal-code>/<total>/<receipt-number>/<date>
```

Validation regex:
```ts
/^https:\/\/mev\.sfs\.md\/receipt-verifier\/([^/]+)\/([\d.]+)\/(\d+)\/(\d{4}-\d{2}-\d{2})$/
```

Parsed immediately on scan — no network call needed for the header.

---

## State Management

### Redux Store shape

```ts
{
  receipts: {
    entries: ScannedEntry[];   // persisted to AsyncStorage
  }
}
// No RTK Query — data fetching is driven by the WebView, not by HTTP queries
```

### Why no RTK Query for the receipt fetch?
The mev.sfs.md receipt page is a JavaScript SPA that blocks server-side HTTP requests (403). RTK Query would only fetch the HTML shell. Data extraction requires a rendered WebView + JS injection. RTK Query is retained in the stack for any future API integrations.

---

## Data Flow — Receipt Screen

```
navigate('/receipt/:id')
       │
       ▼
parse URL → populate ReceiptHeader immediately
       │
       ▼
mount hidden <WebView source={{ uri: url }} />
       │
       ▼  (onLoadEnd)
inject extractReceiptData.js
       │
       ▼  (onMessage)
JSON payload → parseWebViewMessage() → ReceiptData
       │
       ▼
unmount WebView → render ReceiptTable
```

---

## JavaScript Injection

`utils/extractReceiptData.js` — injected into the WebView after page load:

```js
(function () {
  try {
    const items = [];
    // Target the items table — adapt selectors to actual DOM once confirmed
    document.querySelectorAll('table tbody tr').forEach((row, i) => {
      const cells = Array.from(row.querySelectorAll('td')).map(c => c.innerText.trim());
      if (cells.length >= 4) {
        items.push({
          index: i + 1,
          name: cells[0] || cells[1],       // adjust column offset
          qty: parseFloat(cells[1] || cells[2]),
          unitPrice: parseFloat((cells[2] || cells[3]).replace(',', '.')),
          total: parseFloat((cells[3] || cells[4]).replace(',', '.')),
        });
      }
    });

    const result = {
      items,
      merchant: document.querySelector('.merchant-name, h1')?.innerText?.trim() ?? null,
      subtotal: null,
      tax: null,
      total: null,
    };

    window.ReactNativeWebView.postMessage(JSON.stringify(result));
  } catch (e) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ error: e.message }));
  }
})();
```

> **Note:** The exact CSS selectors must be confirmed against the live DOM of mev.sfs.md once accessible from a real device. The selectors above are best-effort based on common government receipt SPA patterns. This is the most likely area requiring adjustment after first real-device test.

---

## Screens & Components

### `app/index.tsx` — Scanner Screen
- Renders `<QRScanner />`
- No other logic at the route level

### `app/receipt/[id].tsx` — Receipt Screen
- Reads `id` from route params
- Looks up `ScannedEntry` from Redux via `selectEntryById(id)`
- Parses URL path segments into `ReceiptMeta`
- Renders: `ReceiptHeader` → `LoadingOverlay` or `ReceiptTable`
- Mounts `HiddenWebView` while loading; unmounts it after data arrives

### `components/scanner/QRScanner.tsx`
- Uses `CameraView` + `useCameraPermissions` from `expo-camera`
- Locks on first scan (`isProcessing` flag + `useFocusEffect` to reset on return)
- Validates URL with regex before dispatching

### `components/receipt/HiddenWebView.tsx`
- `react-native-webview` with `style={{ width: 0, height: 0 }}`
- `injectedJavaScript` or `injectJavaScript()` on `onLoadEnd`
- `onMessage` → calls `onData(parsed)` or `onError(msg)` callback
- 15-second timeout via `useEffect` + `clearTimeout`

### `components/receipt/ReceiptHeader.tsx`
- Displays URL-parsed fields immediately: fiscal code, receipt number, date, total
- Merchant name from WebView data (shown when available, shimmer placeholder until then)

### `components/receipt/ReceiptTable.tsx`
- Receives `ReceiptData`; owns sort state (`sortCol`, `sortDir`)
- Calls `useMemo` to produce `sortedItems`
- Fixed-width layout using `useWindowDimensions` for the Name column

### `components/receipt/SortableHeader.tsx`
- Tappable column header; shows ↑ / ↓ when active
- Three-state toggle: asc → desc → reset

### `components/ui/LoadingOverlay.tsx`
- `ActivityIndicator` + message string

### `components/ui/ErrorMessage.tsx`
- Error message + "Back to Scanner" + optional "Open in Browser" (via `Linking.openURL`)

---

## Type Definitions (`types/models.ts`)

```ts
export interface ScannedEntry {
  id: string;           // UUID
  url: string;          // full mev.sfs.md URL
  timestamp: string;    // ISO 8601
}

export interface ReceiptMeta {
  fiscalCode: string;
  total: number;
  receiptNumber: string;
  date: string;         // YYYY-MM-DD
  currency: 'MDL';
}

export interface ReceiptItem {
  index: number;
  name: string;
  qty: number;
  unitPrice: number;
  total: number;
  vatRate?: number;
}

export interface ReceiptData {
  items: ReceiptItem[];
  merchant?: string;
  address?: string;
  subtotal?: number;
  tax?: number;
  total?: number;
}

export type SortDirection = 'asc' | 'desc' | null;
export type SortableColumn = 'name' | 'qty' | 'unitPrice' | 'total';
```

---

## Storage (`utils/storage.ts`)
- AsyncStorage key: `mevqr_entries`
- Loaded once at app start in `app/_layout.tsx` via `useEffect` → `dispatch(setEntries(...))`
- Written on every new scan via `addEntryToStorage(entry)`

---

## Navigation
- Stack navigator (Expo Router default)
- `app/index.tsx` — root (Scanner)
- `app/receipt/[id].tsx` — pushed on scan

---

## Key Dependencies

| Package | Purpose |
|---|---|
| `expo-camera` | QR scanning |
| `react-native-webview` | Render receipt SPA + JS injection |
| `@reduxjs/toolkit` | Global state (scanned entries) |
| `react-redux` | React bindings |
| `@react-native-async-storage/async-storage` | Persistence |
| `expo-crypto` | UUID generation (`randomUUID()`) |
| `nativewind` v4 | Tailwind styling |

---

## Open Questions / Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | WebView JS selectors may not match actual mev.sfs.md DOM | First real-device test; selectors are in one isolated file (`extractReceiptData.js`) easy to update |
| 2 | WebView may be blocked on the site (UA detection) | Set `userAgent` on WebView to a standard mobile browser UA string |
| 3 | Page loads slowly on mobile | 15-second timeout with "Open in Browser" fallback; header data already visible from URL |
| 4 | Line items may be in Romanian/Russian with non-ASCII characters | Use `.innerText` (not `.textContent`) in JS injection; test with real receipt |
