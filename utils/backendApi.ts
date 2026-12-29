import { Platform } from "react-native";
import type { ReceiptData, ScannedEntry } from "@/types/models";
import { getDeviceIdentity } from "@/utils/deviceIdentity";
import AsyncStorage from "@react-native-async-storage/async-storage";

const API_URL = process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === "android" ? "http://10.0.2.2:3000" : "http://127.0.0.1:3000");

interface BackendReceipt {
  id: string;
  items?: Array<{
    index: number;
    name: string;
    qty: number | string;
    unitPrice: number | string;
    total: number | string;
    vatRate?: number | string | null;
  }>;
  merchant?: string | null;
  address?: string | null;
  subtotal?: number | string | null;
  tax?: number | string | null;
  total?: number | string | null;
  receiptNumber?: string | null;
  receiptDate?: string | null;
  fiscalCode?: string | null;
  registrationNumber?: string | null;
  currency?: string | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await AsyncStorage.getItem("mevqr_google_id_token");
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...init?.headers },
  });
  if (!response.ok) throw new Error(`Backend request failed (${response.status})`);
  return response.json() as Promise<T>;
}

export interface AuthenticatedUser { id: string; email: string; name: string }

export function backendGoogleLogin(idToken: string) {
  return request<{ user: AuthenticatedUser }>("/api/v1/auth/google", {
    method: "POST", headers: { authorization: `Bearer ${idToken}` }, body: JSON.stringify({ idToken }),
  });
}

function numberOrUndefined(value: number | string | null | undefined) {
  if (value == null) return undefined;
  const result = Number(value);
  return Number.isFinite(result) ? result : undefined;
}

export function backendReceiptData(receipt: BackendReceipt): ReceiptData | undefined {
  if (!receipt.items?.length) return undefined;
  return {
    items: receipt.items.map((item, index) => ({
      index: index + 1,
      name: item.name,
      qty: Number(item.qty),
      unitPrice: Number(item.unitPrice),
      total: Number(item.total),
      vatRate: numberOrUndefined(item.vatRate),
    })),
    merchant: receipt.merchant ?? undefined,
    address: receipt.address ?? undefined,
    subtotal: numberOrUndefined(receipt.subtotal),
    tax: numberOrUndefined(receipt.tax),
    total: numberOrUndefined(receipt.total),
    receiptNumber: receipt.receiptNumber ?? undefined,
    date: receipt.receiptDate ?? undefined,
    fiscalCode: receipt.fiscalCode ?? undefined,
    registrationNumber: receipt.registrationNumber ?? undefined,
    currency: receipt.currency ?? undefined,
  };
}

export async function createBackendReceipt(entry: ScannedEntry) {
  const device = await getDeviceIdentity();
  const result = await request<{ receipt: BackendReceipt; created: boolean }>(
    "/api/v1/receipts",
    {
      method: "POST",
      body: JSON.stringify({ localId: entry.id, sourceUrl: entry.url, scannedAt: entry.timestamp, device }),
    },
  );
  return {
    backendId: result.receipt.id,
    created: result.created,
    data: backendReceiptData(result.receipt),
  };
}

export async function saveBackendReceiptData(id: string, data: ReceiptData) {
  return request<{ receipt: BackendReceipt; updated: boolean }>(
    `/api/v1/receipts/${encodeURIComponent(id)}/data`,
    { method: "PUT", body: JSON.stringify(data) },
  );
}
