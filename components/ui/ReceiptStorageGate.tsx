import type { PropsWithChildren } from "react";
import { Text, View } from "react-native";
import { ActionButton } from "@/components/ui/ActionButton";
import { LoadingOverlay } from "@/components/ui/LoadingOverlay";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { useAppSelector } from "@/hooks/useAppSelector";
import {
  hydrateReceipts,
  selectReceiptStorage,
} from "@/store/slices/receiptsSlice";

export function ReceiptStorageGate({ children }: PropsWithChildren) {
  const dispatch = useAppDispatch();
  const status = useAppSelector((state) => selectReceiptStorage(state).status);
  if (status === "ready") return children;

  return (
    <View className="flex-1 justify-center bg-paper px-6 dark:bg-slate-950">
      {status === "error" ? (
        <View className="gap-4">
          <Text
            accessibilityRole="alert"
            className="text-center text-lg text-ink dark:text-white"
          >
            Could not load saved receipts.
          </Text>
          <ActionButton
            label="Try Again"
            onPress={() => void dispatch(hydrateReceipts())}
          />
        </View>
      ) : (
        <LoadingOverlay message="Loading saved receipts…" />
      )}
    </View>
  );
}
