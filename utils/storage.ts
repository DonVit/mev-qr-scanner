import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEY } from "@/constants/config";
import type { ReceiptData, ScannedEntry } from "@/types/models";
import { parseReceiptUrl } from "@/utils/parseReceiptUrl";
import { parseWebViewMessage } from "@/utils/parseWebViewMessage";

function receiptDataKey(id: string): string {
  return STORAGE_KEY + ":data:" + id;
}

function isScannedEntry(value: unknown): value is ScannedEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    (!("backendDataSynced" in value) ||
      value.backendDataSynced === undefined ||
      typeof value.backendDataSynced === "boolean") &&
    (!("downloadFailed" in value) ||
      value.downloadFailed === undefined ||
      typeof value.downloadFailed === "boolean") &&
    (!("downloadError" in value) ||
      value.downloadError === undefined ||
      typeof value.downloadError === "string") &&
    (!("backendId" in value && value.backendId !== undefined) ||
      (typeof value.backendId === "string" && value.backendId.length > 0)) &&
    "url" in value &&
    typeof value.url === "string" &&
    parseReceiptUrl(value.url) !== null &&
    "timestamp" in value &&
    typeof value.timestamp === "string" &&
    Number.isFinite(Date.parse(value.timestamp))
  );
}

export async function loadEntries(): Promise<ScannedEntry[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (raw === null) return [];

  const stored: unknown = JSON.parse(raw);
  if (!Array.isArray(stored)) throw new Error("Invalid receipt storage");

  const urls = new Set<string>();
  const entries = stored
    .filter(isScannedEntry)
    .filter(({ url }) => {
      if (urls.has(url)) return false;
      urls.add(url);
      return true;
    })
    .map(
      ({
        id,
        url,
        timestamp,
        backendId,
        backendDataSynced,
        downloadFailed,
        downloadError,
      }) => ({
        id,
        url,
        timestamp,
        backendId,
        backendDataSynced,
        downloadFailed,
        downloadError,
      }),
    );
  if (!entries.length) return entries;

  const cache = new Map(
    await AsyncStorage.multiGet(entries.map(({ id }) => receiptDataKey(id))),
  );
  return entries.map((entry) => {
    const rawData = cache.get(receiptDataKey(entry.id));
    const data = rawData && parseWebViewMessage(rawData);
    return data ? { ...entry, data } : entry;
  });
}

export async function saveEntries(entries: ScannedEntry[]): Promise<void> {
  const scans = entries.map(
    ({
      id,
      url,
      timestamp,
      backendId,
      backendDataSynced,
      downloadFailed,
      downloadError,
    }) => ({
      id,
      url,
      timestamp,
      ...(backendId ? { backendId } : {}),
      ...(backendDataSynced ? { backendDataSynced } : {}),
      ...(downloadFailed ? { downloadFailed } : {}),
      ...(downloadError ? { downloadError } : {}),
    }),
  );
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(scans));
}

export async function saveReceiptData(
  id: string,
  data: ReceiptData,
): Promise<void> {
  await AsyncStorage.setItem(receiptDataKey(id), JSON.stringify(data));
}

export async function deleteReceiptData(id: string): Promise<void> {
  await AsyncStorage.removeItem(receiptDataKey(id));
}
