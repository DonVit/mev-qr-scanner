import { Text, View } from "react-native";
import type { ReceiptData, ReceiptMeta } from "@/types/models";
import { formatReceiptAmount } from "@/utils/formatReceiptAmount";

interface ReceiptHeaderProps {
  meta: ReceiptMeta;
  data?: ReceiptData;
}

export function ReceiptHeader({ meta, data }: ReceiptHeaderProps) {
  return (
    <View className="gap-4 rounded-3xl bg-pine p-5">
      <View className="gap-1">
        {meta.receiptNumber && (
          <Text className="text-sm font-medium text-mint">
            Receipt #{meta.receiptNumber}
          </Text>
        )}
        <Text
          accessibilityRole="header"
          className="text-2xl font-bold text-white"
        >
          {data?.merchant || "Fiscal receipt"}
        </Text>
        {data?.address && (
          <Text className="text-sm text-emerald-50">{data.address}</Text>
        )}
      </View>
      {meta.total !== undefined && (
        <View>
          <Text className="text-sm text-emerald-50">Total</Text>
          <Text className="mt-1 text-3xl font-bold tabular-nums text-white">
            {formatReceiptAmount(meta.total, meta.currency)}
          </Text>
        </View>
      )}
      {(meta.registrationNumber || meta.fiscalCode || meta.date) && (
        <View className="flex-row flex-wrap gap-x-6 gap-y-2 border-t border-white/20 pt-4">
          {(meta.registrationNumber || meta.fiscalCode) && (
            <View>
              <Text className="text-sm text-emerald-50">
                {meta.registrationNumber ? "Register number" : "Fiscal code"}
              </Text>
              <Text className="font-semibold text-white">
                {meta.registrationNumber ?? meta.fiscalCode}
              </Text>
            </View>
          )}
          {meta.date && (
            <View>
              <Text className="text-sm text-emerald-50">Date</Text>
              <Text className="font-semibold text-white">{meta.date}</Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
