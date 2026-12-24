/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { configureStore } from "@reduxjs/toolkit";
import { STORAGE_KEY } from "@/constants/config";
import receipts, {
  hydrateReceipts,
  storeReceiptData,
  storeScan,
} from "@/store/slices/receiptsSlice";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);
jest.mock("expo-crypto", () => {
  let nextId = 0;
  return {
    randomUUID: () =>
      `00000000-0000-4000-8000-${String(++nextId).padStart(12, "0")}`,
  };
});

const url =
  "https://mev.sfs.md/receipt-verifier/J702001462/1646.86/13366/2026-11-07";
const second =
  "https://sift-mev.sfs.md/receipt/H123456789/12.50/0042/2026-12-17";

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

test("serializes concurrent scans, deduplicates by URL and restores the saved entries", async () => {
  const store = configureStore({ reducer: { receipts } });
  await store.dispatch(hydrateReceipts()).unwrap();

  const [firstScan, duplicate, secondScan] = await Promise.all(
    [url, url, second].map((value) =>
      store.dispatch(storeScan(value)).unwrap(),
    ),
  );
  expect(duplicate).toEqual(firstScan);
  expect(secondScan.id).not.toBe(firstScan.id);
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
  expect(AsyncStorage.setItem).toHaveBeenLastCalledWith(
    STORAGE_KEY,
    JSON.stringify([firstScan, secondScan]),
  );

  const reopened = configureStore({ reducer: { receipts } });
  await reopened.dispatch(hydrateReceipts()).unwrap();
  expect(reopened.getState().receipts.entries).toEqual([firstScan, secondScan]);
  await expect(reopened.dispatch(storeScan(url)).unwrap()).resolves.toEqual(
    firstScan,
  );
  expect(AsyncStorage.setItem).toHaveBeenCalledTimes(2);
});

test("a failed write leaves Redux unchanged and can be retried", async () => {
  const store = configureStore({ reducer: { receipts } });
  await store.dispatch(hydrateReceipts()).unwrap();
  jest
    .mocked(AsyncStorage.setItem)
    .mockRejectedValueOnce(new Error("Disk unavailable"));

  await expect(store.dispatch(storeScan(url)).unwrap()).rejects.toMatchObject({
    message: "Disk unavailable",
  });
  expect(store.getState().receipts.entries).toEqual([]);
  await expect(store.dispatch(storeScan(url)).unwrap()).resolves.toMatchObject({
    url,
  });
});

test("hydrates earlier scans and preserves saved items when new receipts are scanned", async () => {
  const legacy = {
    id: "earlier-scan",
    url,
    timestamp: "2026-11-10T10:00:00.000Z",
  };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([legacy]));
  const store = configureStore({ reducer: { receipts } });
  await store.dispatch(hydrateReceipts()).unwrap();
  expect(store.getState().receipts.entries).toEqual([legacy]);

  const data = {
    merchant: "Magazin",
    items: [{ index: 1, name: "Pâine", qty: 1, unitPrice: 12, total: 12 }],
  };
  const [added] = await Promise.all([
    store.dispatch(storeScan(second)).unwrap(),
    store.dispatch(storeReceiptData({ id: legacy.id, data })).unwrap(),
  ]);
  expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? "")).toEqual([
    legacy,
    added,
  ]);

  const reopened = configureStore({ reducer: { receipts } });
  await reopened.dispatch(hydrateReceipts()).unwrap();
  expect(reopened.getState().receipts.entries).toEqual([
    { ...legacy, data },
    added,
  ]);
});

test("a failed item cache write stays retryable and preserves the scanned receipt", async () => {
  const store = configureStore({ reducer: { receipts } });
  await store.dispatch(hydrateReceipts()).unwrap();
  const entry = await store.dispatch(storeScan(url)).unwrap();
  const data = {
    items: [{ index: 1, name: "Pâine", qty: 1, unitPrice: 12, total: 12 }],
  };
  jest
    .mocked(AsyncStorage.setItem)
    .mockRejectedValueOnce(new Error("Disk unavailable"));

  await expect(
    store.dispatch(storeReceiptData({ id: entry.id, data })).unwrap(),
  ).rejects.toMatchObject({ message: "Disk unavailable" });
  expect(store.getState().receipts.entries).toEqual([entry]);

  await store.dispatch(storeReceiptData({ id: entry.id, data })).unwrap();
  expect(store.getState().receipts.entries).toEqual([{ ...entry, data }]);
});
