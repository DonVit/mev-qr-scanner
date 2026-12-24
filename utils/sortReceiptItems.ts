import type { ReceiptItem, ReceiptSort, SortableColumn } from "@/types/models";

export function nextReceiptSort(
  current: ReceiptSort | null,
  column: SortableColumn,
) {
  if (current?.column !== column) return { column, direction: "asc" } as const;
  return current.direction === "asc"
    ? ({ column, direction: "desc" } as const)
    : null;
}

export function sortReceiptItems(
  items: ReceiptItem[],
  sort: ReceiptSort | null,
): ReceiptItem[] {
  if (!sort) return items;
  const { column, direction } = sort;
  return [...items].sort((a, b) => {
    const difference =
      column === "name" ? a.name.localeCompare(b.name) : a[column] - b[column];
    return (
      (direction === "asc" ? difference : -difference) || a.index - b.index
    );
  });
}
