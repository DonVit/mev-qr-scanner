# Tasks — mevqr

## Task 1 — Project Scaffold & Config
- [x] Create `package.json` with all dependencies (expo, expo-router, expo-camera, react-native-webview, redux toolkit, react-redux, async-storage, expo-crypto, nativewind, tailwindcss)
- [x] Create `app.json` (Expo config, camera permission, scheme, typedRoutes)
- [x] Create `tsconfig.json` (strict mode, path aliases)
- [x] Create `babel.config.js` (NativeWind preset + module-resolver for path aliases)
- [x] Create `metro.config.js` (withNativeWind wrapper)
- [x] Create `tailwind.config.js` (content paths, NativeWind preset, custom primary color)
- [x] Create `global.css` (@tailwind directives)
- [x] Create `nativewind-env.d.ts`

## Task 2 — Types & Constants
- [x] Create `types/models.ts` (`ScannedEntry`, `ReceiptMeta`, `ReceiptItem`, `ReceiptData`, `SortDirection`, `SortableColumn`)
- [x] Create `constants/config.ts` (`RECEIPT_DOMAIN`, `RECEIPT_URL_REGEX`, `WEBVIEW_TIMEOUT_MS`, `STORAGE_KEY`, `CURRENCY_DEFAULT`)

## Task 3 — Redux Store
- [x] Create `store/slices/receiptsSlice.ts` (`addEntry`, `removeEntry`, `setEntries` reducers; `selectAllEntries`, `selectEntryById` selectors)
- [x] Create `store/index.ts` (`configureStore`, export `RootState`, `AppDispatch`)
- [x] Create `hooks/useAppDispatch.ts`
- [x] Create `hooks/useAppSelector.ts`

## Task 4 — Utilities
- [x] Create `utils/storage.ts` (`saveEntries`, `loadEntries`, `addEntryToStorage` using AsyncStorage)
- [x] Create `utils/parseReceiptUrl.ts` (validate URL with regex, parse 4 path segments into `ReceiptMeta`)
- [x] Create `utils/extractReceiptData.js` (self-invoking JS string injected into WebView to extract items + merchant from DOM; `window.ReactNativeWebView.postMessage(JSON.stringify(result))`)

## Task 5 — UI Components
- [x] Create `components/ui/LoadingOverlay.tsx` (`ActivityIndicator` + message prop)
- [x] Create `components/ui/ErrorMessage.tsx` (message + "Back to Scanner" button + optional "Open in Browser" via `Linking.openURL`)
- [x] Create `components/receipt/SortableHeader.tsx` (tappable header cell, active indicator ↑/↓, three-state toggle via `onPress` callback)
- [x] Create `components/receipt/ReceiptHeader.tsx` (fiscal code, receipt number, date, total from `ReceiptMeta`; merchant name from `ReceiptData` with placeholder)
- [x] Create `components/receipt/ReceiptTable.tsx` (owns `sortCol`/`sortDir` state; `useMemo` for sorted items; fixed-width columns via `useWindowDimensions`; summary row)
- [x] Create `components/receipt/HiddenWebView.tsx` (`react-native-webview` with `width:0, height:0`; injects `extractReceiptData.js` on `onLoadEnd`; 15s timeout; `onData`/`onError` callbacks)
- [x] Create `components/scanner/QRScanner.tsx` (full-screen `CameraView`, QR targeting overlay, `useCameraPermissions`, `useFocusEffect` to reset lock, URL validation before dispatch)

## Task 6 — Screens (Expo Router)
- [x] Create `app/_layout.tsx` (Redux `Provider`, import `global.css`, `Stack` navigator, load AsyncStorage entries on mount)
- [x] Create `app/index.tsx` (renders `<QRScanner />`)
- [x] Create `app/receipt/[id].tsx` (gets `id` from params → `selectEntryById` → `parseReceiptUrl` → renders header + hidden WebView + loading/table toggle)
- [x] Create `app/+not-found.tsx`

## Task 7 — Integration & Polish
- [x] Wire `HiddenWebView` `onData` → unmount WebView, render `ReceiptTable`
- [x] Wire `HiddenWebView` `onError` → render `ErrorMessage` with "Open in Browser" fallback
- [x] Set WebView `userAgent` to a standard mobile browser string to avoid 403 blocks
- [x] Confirm JS injection selectors against live mev.sfs.md DOM (first real-device test)
- [x] Update `extractReceiptData.js` selectors based on real DOM findings
- [-] Test sort: asc → desc → reset cycle on all four columns
- [~] Test camera permission grant/deny flows
- [~] Test invalid QR code alert and scanner reactivation
- [~] Test AsyncStorage persistence across app restarts
