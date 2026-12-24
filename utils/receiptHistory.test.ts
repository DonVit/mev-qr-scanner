import type { ScannedEntry } from "@/types/models";
import {
  getItemPriceHistory,
  listReceiptHistory,
  searchReceiptItems,
} from "@/utils/receiptHistory";

function receipt(
  id: string,
  date: string,
  scanTime: string,
  name?: string,
  unitPrice = 12.5,
  qty = 1,
  currency?: string,
): ScannedEntry {
  return {
    id,
    url: "https://sift-mev.sfs.md/receipt/H123456789/12.50/" + id + "/" + date,
    timestamp: scanTime,
    data: name
      ? {
          currency,
          items: [{ index: 1, name, qty, unitPrice, total: qty * unitPrice }],
        }
      : undefined,
  };
}

const receipts = listReceiptHistory([
  receipt("21", "2026-11-07", "2026-12-20T10:00:00.000Z", "Pâine albă"),
  receipt("22", "2026-12-17", "2026-12-17T11:00:00.000Z"),
  receipt("23", "2026-12-10", "2026-12-19T10:00:00.000Z", "Pâine integrală"),
  receipt("24", "2026-12-17", "2026-12-17T12:00:00.000Z", "Lapte"),
]);

test("lists every scan by receipt date and uses scan time to break ties", () => {
  expect(receipts.map(({ entry }) => entry.id)).toEqual([
    "24",
    "22",
    "23",
    "21",
  ]);
});

test("matches item names across receipts without case or accents and returns the receipt dates", () => {
  const matches = searchReceiptItems(receipts, "  PAINE   ");
  expect(
    matches.map(({ item, receipt }) => [item.name, receipt.meta.date]),
  ).toEqual([
    ["Pâine integrală", "2026-12-10"],
    ["Pâine albă", "2026-11-07"],
  ]);
  expect(searchReceiptItems(receipts, "bere")).toEqual([]);
  expect(searchReceiptItems(receipts, "  ")).toEqual([]);
});

test("charts identical names chronologically and averages unit prices on the same receipt date", () => {
  const history = listReceiptHistory([
    receipt("31", "2026-11-07", "2026-12-20T10:00:00.000Z", "Pâine albă", 9, 3),
    receipt("32", "2026-11-07", "2026-11-08T10:00:00.000Z", " paine ALBA ", 11),
    receipt(
      "33",
      "2026-12-17",
      "2026-12-17T10:00:00.000Z",
      "Pâine albă",
      15,
      2,
    ),
    receipt(
      "34",
      "2026-12-17",
      "2026-12-17T11:00:00.000Z",
      "Pâine integrală",
      20,
    ),
    receipt(
      "35",
      "2026-11-07",
      "2026-11-07T10:00:00.000Z",
      "Pâine albă",
      2,
      1,
      "EUR",
    ),
    receipt(
      "36",
      "2026-11-07",
      "2026-11-07T11:00:00.000Z",
      "Pâine albă",
      3,
      2,
      "EUR",
    ),
  ]);

  const series = getItemPriceHistory(searchReceiptItems(history, "paine"));
  expect(series).toHaveLength(1);
  expect(series[0]).toMatchObject({
    name: "Pâine albă",
    currency: "MDL",
    points: [
      { date: "2026-11-07", unitPrice: 10, observations: 2 },
      { date: "2026-12-17", unitPrice: 15, observations: 1 },
    ],
  });
  expect(
    getItemPriceHistory(searchReceiptItems(history, "paine integrala")),
  ).toEqual([]);
});
