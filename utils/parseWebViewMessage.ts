import type { ReceiptData, ReceiptItem } from "@/types/models";
import { isReceiptDate } from "@/utils/parseReceiptUrl";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function number(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function text(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

export function parseWebViewMessage(message: string): ReceiptData | null {
  let payload: unknown;
  try {
    payload = JSON.parse(message);
  } catch {
    return null;
  }
  if (
    !isRecord(payload) ||
    !Array.isArray(payload.items) ||
    !payload.items.length
  ) {
    return null;
  }

  const items: ReceiptItem[] = [];
  for (const item of payload.items) {
    if (!isRecord(item)) return null;
    const name = text(item.name);
    const qty = number(item.qty);
    const unitPrice = number(item.unitPrice);
    const total = number(item.total);
    if (
      !name ||
      qty === undefined ||
      unitPrice === undefined ||
      total === undefined
    ) {
      return null;
    }
    items.push({
      index: items.length + 1,
      name,
      qty,
      unitPrice,
      total,
      vatRate: number(item.vatRate),
    });
  }

  const currency = text(payload.currency)?.toUpperCase();
  const date = text(payload.date);
  const receiptNumber = text(payload.receiptNumber);
  return {
    items,
    merchant: text(payload.merchant),
    address: text(payload.address),
    subtotal: number(payload.subtotal),
    tax: number(payload.tax),
    total: number(payload.total),
    receiptNumber:
      receiptNumber && /^\d+$/.test(receiptNumber) ? receiptNumber : undefined,
    date: date && isReceiptDate(date) ? date : undefined,
    fiscalCode: text(payload.fiscalCode),
    registrationNumber: text(payload.registrationNumber),
    currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : undefined,
  };
}
