import type { ReceiptItem, SortableColumn } from "@/types/models";
import { nextReceiptSort, sortReceiptItems } from "@/utils/sortReceiptItems";

const items: ReceiptItem[] = [
  { index: 1, name: "Milk", qty: 3, unitPrice: 5, total: 15 },
  { index: 2, name: "Bread", qty: 1, unitPrice: 12, total: 12 },
  { index: 3, name: "Apples", qty: 2, unitPrice: 10, total: 20 },
];

const cases: [SortableColumn, number[]][] = [
  ["index", [1, 2, 3]],
  ["name", [3, 2, 1]],
  ["qty", [2, 3, 1]],
  ["unitPrice", [1, 3, 2]],
  ["total", [2, 1, 3]],
];

test.each(cases)(
  "%s cycles through ascending, descending and original order",
  (column, order) => {
    const asc = nextReceiptSort(null, column);
    const desc = nextReceiptSort(asc, column);
    expect(sortReceiptItems(items, asc).map(({ index }) => index)).toEqual(
      order,
    );
    expect(sortReceiptItems(items, desc).map(({ index }) => index)).toEqual(
      [...order].reverse(),
    );
    expect(sortReceiptItems(items, nextReceiptSort(desc, column))).toEqual(
      items,
    );
    expect(items.map(({ index }) => index)).toEqual([1, 2, 3]);
  },
);

test("switching columns starts at ascending and equal values retain receipt order", () => {
  expect(
    nextReceiptSort({ column: "qty", direction: "desc" }, "unitPrice"),
  ).toEqual({
    column: "unitPrice",
    direction: "asc",
  });
  const tied = items.map((item) => ({ ...item, qty: 1 }));
  expect(sortReceiptItems(tied, { column: "qty", direction: "desc" })).toEqual(
    tied,
  );
});
