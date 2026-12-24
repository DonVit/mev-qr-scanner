import type { ReceiptItem, ReceiptMeta, ScannedEntry } from "@/types/models";
import { mergeReceiptMeta, parseReceiptUrl } from "@/utils/parseReceiptUrl";

export interface HistoryReceipt {
  entry: ScannedEntry;
  meta: ReceiptMeta;
}

export interface ReceiptItemMatch {
  item: ReceiptItem;
  receipt: HistoryReceipt;
}

export interface ItemPricePoint {
  date: string;
  unitPrice: number;
  observations: number;
}

export interface ItemPriceSeries {
  key: string;
  name: string;
  currency: string;
  points: ItemPricePoint[];
}

export function listReceiptHistory(entries: ScannedEntry[]): HistoryReceipt[] {
  return entries
    .flatMap((entry) => {
      const meta = parseReceiptUrl(entry.url);
      return meta ? [{ entry, meta: mergeReceiptMeta(meta, entry.data) }] : [];
    })
    .sort(
      (first, second) =>
        (second.meta.date ?? "").localeCompare(first.meta.date ?? "") ||
        Date.parse(second.entry.timestamp) - Date.parse(first.entry.timestamp),
    );
}

function normalizeItemName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function searchReceiptItems(
  receipts: HistoryReceipt[],
  query: string,
): ReceiptItemMatch[] {
  const term = normalizeItemName(query);
  if (!term) return [];

  return receipts.flatMap((receipt) =>
    (receipt.entry.data?.items ?? [])
      .filter(({ name }) => normalizeItemName(name).includes(term))
      .map((item) => ({ item, receipt })),
  );
}

export function getItemPriceHistory(
  matches: ReceiptItemMatch[],
): ItemPriceSeries[] {
  const groups = new Map<
    string,
    {
      name: string;
      currency: string;
      dates: Map<string, { sum: number; count: number }>;
    }
  >();

  for (const { item, receipt } of matches) {
    const { date, currency } = receipt.meta;
    if (!date || !Number.isFinite(item.unitPrice)) continue;
    const key = JSON.stringify([normalizeItemName(item.name), currency]);
    let group = groups.get(key);
    if (!group) {
      group = { name: item.name, currency, dates: new Map() };
      groups.set(key, group);
    }

    const day = group.dates.get(date) ?? { sum: 0, count: 0 };
    day.sum += item.unitPrice;
    day.count += 1;
    group.dates.set(date, day);
  }

  const series: ItemPriceSeries[] = [];
  for (const [key, { name, currency, dates }] of groups) {
    if (dates.size < 2) continue;
    const points = [...dates]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { sum, count }]) => ({
        date,
        unitPrice: sum / count,
        observations: count,
      }));
    series.push({ key, name, currency, points });
  }
  return series;
}
