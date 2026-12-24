import { useMemo, useState } from "react";
import { ScrollView, Text, View, useWindowDimensions } from "react-native";
import { SortableHeader } from "@/components/receipt/SortableHeader";
import type { ReceiptData, ReceiptSort, SortableColumn } from "@/types/models";
import { formatReceiptAmount } from "@/utils/formatReceiptAmount";
import { nextReceiptSort, sortReceiptItems } from "@/utils/sortReceiptItems";

interface ReceiptTableProps {
  data: ReceiptData;
  total?: number;
  currency: string;
}

export function ReceiptTable({ data, total, currency }: ReceiptTableProps) {
  const { width } = useWindowDimensions();
  const [sort, setSort] = useState<ReceiptSort | null>(null);
  const items = useMemo(
    () => sortReceiptItems(data.items, sort),
    [data.items, sort],
  );

  const columns: { key: SortableColumn; label: string; width: number }[] = [
    { key: "index", label: "#", width: 46 },
    { key: "name", label: "Name", width: Math.max(118, width - 316) },
    { key: "qty", label: "Qty", width: 58 },
    { key: "unitPrice", label: "Unit Price", width: 91 },
    { key: "total", label: "Total", width: 81 },
  ];
  const summary = [
    { label: "Subtotal", amount: data.subtotal },
    { label: "VAT / Tax", amount: data.tax },
    { label: "Total", amount: total },
  ];

  return (
    <View className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <ScrollView horizontal>
        <View>
          <View className="flex-row bg-slate-100 dark:bg-slate-900">
            {columns.map(({ key, label, width: columnWidth }) => (
              <SortableHeader
                key={key}
                label={label}
                width={columnWidth}
                direction={sort?.column === key ? sort.direction : undefined}
                onPress={() =>
                  setSort((current) => nextReceiptSort(current, key))
                }
              />
            ))}
          </View>
          {items.map((item) => {
            const cells = [
              item.index,
              item.name,
              item.qty,
              formatReceiptAmount(item.unitPrice),
              formatReceiptAmount(item.total),
            ];
            return (
              <View
                key={item.index}
                className="flex-row border-t border-slate-200 dark:border-slate-700"
              >
                {columns.map(({ key, width: columnWidth }, index) => (
                  <Text
                    key={key}
                    style={{ width: columnWidth }}
                    className="px-2 py-3 text-sm tabular-nums text-ink dark:text-white"
                  >
                    {cells[index]}
                  </Text>
                ))}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <View className="gap-2 border-t border-slate-200 p-4 dark:border-slate-700">
        {summary.map(({ label, amount }) =>
          amount === undefined ? null : (
            <View
              key={label}
              className="flex-row items-baseline justify-between gap-2"
            >
              <Text className="text-sm font-medium text-ink dark:text-white">
                {label}
              </Text>
              <Text className="text-sm font-semibold tabular-nums text-ink dark:text-white">
                {formatReceiptAmount(amount, currency)}
              </Text>
            </View>
          ),
        )}
      </View>
    </View>
  );
}
