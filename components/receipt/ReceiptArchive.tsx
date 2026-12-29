import { useCallback, useMemo, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import {
  Alert,
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HiddenWebView } from "@/components/receipt/HiddenWebView";
import { ItemPriceHistory } from "@/components/receipt/ItemPriceHistory";
import { ActionButton } from "@/components/ui/ActionButton";
import { ReceiptStorageGate } from "@/components/ui/ReceiptStorageGate";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { useAppSelector } from "@/hooks/useAppSelector";
import {
  clearReceiptDownloadFailure,
  deleteReceipt,
  markReceiptDownloadFailed,
  selectReceiptStorage,
  storeReceiptData,
} from "@/store/slices/receiptsSlice";
import type { ReceiptData, ScannedEntry } from "@/types/models";
import { formatReceiptAmount } from "@/utils/formatReceiptAmount";
import {
  getItemPriceHistory,
  listReceiptHistory,
  searchReceiptItems,
  type HistoryReceipt,
} from "@/utils/receiptHistory";

type ArchiveSection = "search" | "history";
type ReceiptColor = "green" | "yellow" | "red";

function receiptColor({ entry }: HistoryReceipt): ReceiptColor {
  if (entry.downloadFailed || entry.backendSyncStatus === "failed") return "red";
  if (
    entry.backendSyncStatus === "synced" ||
    (entry.backendId && (!entry.data || entry.backendDataSynced))
  ) return "green";
  return "yellow";
}

function receiptTitle({ entry, meta }: HistoryReceipt) {
  return (
    entry.data?.merchant ??
    (meta.receiptNumber ? "Receipt #" + meta.receiptNumber : "Fiscal receipt")
  );
}

export function ReceiptArchive({ section }: { section: ArchiveSection }) {
  return (
    <ReceiptStorageGate>
      <ReceiptArchiveContent section={section} />
    </ReceiptStorageGate>
  );
}

function ReceiptArchiveContent({ section }: { section: ArchiveSection }) {
  const dispatch = useAppDispatch();
  const entries = useAppSelector(
    (state) => selectReceiptStorage(state).entries,
  );
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [receiptFilter, setReceiptFilter] = useState<ReceiptColor | null>(null);
  const receipts = useMemo(() => listReceiptHistory(entries), [entries]);
  const matches = useMemo(
    () => searchReceiptItems(receipts, query),
    [receipts, query],
  );
  const priceHistory = useMemo(() => getItemPriceHistory(matches), [matches]);
  const missing = receipts.filter(({ entry }) => !entry.data);
  const pending = missing.filter(({ entry }) => !entry.downloadFailed);
  const next = focused ? pending[0]?.entry : undefined;
  const failed = missing.filter(({ entry }) => entry.downloadFailed);
  const failureCount = failed.length;
  const colorCounts = useMemo(() => {
    const counts: Record<ReceiptColor, number> = { green: 0, yellow: 0, red: 0 };
    for (const receipt of receipts) counts[receiptColor(receipt)] += 1;
    return counts;
  }, [receipts]);
  const visibleReceipts = receiptFilter
    ? receipts.filter((receipt) => receiptColor(receipt) === receiptFilter)
    : receipts;
  const isSearch = section === "search";
  let emptySearchMessage: string | undefined;
  if (!receipts.length) {
    emptySearchMessage = "No scanned receipts yet.";
  } else if (query.trim() && !pending.length) {
    emptySearchMessage = missing.length
      ? "No matches in loaded receipts."
      : "No items match your search.";
  }

  function openReceipt(id: string) {
    router.push({ pathname: "/receipt/[id]", params: { id, source: section } });
  }

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const markFailed = useCallback(
    (id: string, message: string) => {
      void dispatch(markReceiptDownloadFailed({ id, message }));
    },
    [dispatch],
  );

  function retryFailed() {
    for (const { entry } of failed) {
      void dispatch(clearReceiptDownloadFailure(entry.id));
    }
  }

  function openUrl(url: string) {
    void Linking.openURL(url).catch(() =>
      Alert.alert("Could not open the browser."),
    );
  }

  function confirmDelete(id: string) {
    Alert.alert(
      "Delete receipt from this device?",
      "This permanently removes the saved receipt and its items from this device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void dispatch(deleteReceipt(id)),
        },
      ],
    );
  }

  const pendingMessage =
    pending.length === 1
      ? "Loading items from 1 receipt…"
      : `Loading items from ${pending.length} receipts…`;

  return (
    <View className="flex-1 bg-paper dark:bg-slate-950">
      {next && (
        <HistoryReceiptLoader
          key={next.id}
          entry={next}
          onFailure={markFailed}
        />
      )}
      <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1 }}>
        <View className="gap-4 px-5 pb-3 pt-3">
          <Text
            accessibilityRole="header"
            className="text-3xl font-bold text-ink dark:text-white"
          >
            {isSearch ? "Search items" : "Receipts"}
          </Text>
          {isSearch && (
            <TextInput
              accessibilityLabel="Search for an item"
              value={query}
              onChangeText={setQuery}
              placeholder="Search item names"
              placeholderTextColor="#64748b"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="while-editing"
              returnKeyType="search"
              className="min-h-12 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          )}
          {pending.length > 0 && (
            <View
              className="flex-row items-center gap-2"
              accessibilityLiveRegion="polite"
            >
              <ActivityIndicator size="small" />
              <Text className="flex-1 text-sm text-slate-600 dark:text-slate-300">
                {pendingMessage}
              </Text>
            </View>
          )}
          {!isSearch && (
            <View className="flex-row gap-2" accessibilityLabel="Filter receipts by save status">
              {(["green", "yellow", "red"] as const).map((color) => (
                colorCounts[color] > 0 ? (
                  <Pressable
                    key={color}
                    accessibilityRole="button"
                    accessibilityState={{ selected: receiptFilter === color }}
                    accessibilityLabel={`${color} receipts: ${colorCounts[color]}`}
                    onPress={() => setReceiptFilter(receiptFilter === color ? null : color)}
                    className={`min-w-12 items-center rounded-lg border-2 px-3 py-2 ${
                      receiptFilter === color ? "border-ink dark:border-white" : "border-transparent"
                    } ${color === "green" ? "bg-green-500" : color === "yellow" ? "bg-yellow-400" : "bg-red-500"}`}
                  >
                    <Text className="font-bold text-white">{colorCounts[color]}</Text>
                  </Pressable>
                ) : null
              ))}
              {failureCount > 0 && (
                <ActionButton label="Retry failed receipts" onPress={retryFailed} secondary />
              )}
            </View>
          )}
        </View>
        {isSearch ? (
          <FlatList
            key="items"
            data={matches}
            keyExtractor={({ item, receipt }) =>
              receipt.entry.id + ":" + item.index
            }
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingBottom: 24,
              gap: 10,
            }}
            ListHeaderComponent={
              priceHistory.length ? (
                <ItemPriceHistory series={priceHistory} />
              ) : undefined
            }
            ListEmptyComponent={
              emptySearchMessage ? (
                <HistoryNotice message={emptySearchMessage} />
              ) : undefined
            }
            renderItem={({ item: { item, receipt } }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => openReceipt(receipt.entry.id)}
                className="flex-row items-start gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 active:opacity-75 dark:border-slate-700 dark:bg-slate-800"
              >
                <View className="flex-1 gap-1">
                  <Text className="text-base font-semibold text-ink dark:text-white">
                    {item.name}
                  </Text>
                  <Text className="text-sm text-slate-600 dark:text-slate-300">
                    {receiptTitle(receipt)}
                  </Text>
                </View>
                <View className="max-w-[45%] items-end gap-1">
                  <Text className="text-right text-sm font-semibold text-pine dark:text-mint">
                    {formatReceiptAmount(item.unitPrice, receipt.meta.currency)}
                  </Text>
                  {receipt.meta.date && (
                    <Text className="text-right text-sm text-slate-600 dark:text-slate-300">
                      {receipt.meta.date}
                    </Text>
                  )}
                </View>
              </Pressable>
            )}
          />
        ) : (
          <FlatList
            key="receipts"
            data={visibleReceipts}
            keyExtractor={({ entry }) => entry.id}
            contentContainerStyle={{
              paddingHorizontal: 20,
              paddingBottom: 24,
              gap: 10,
            }}
            ListEmptyComponent={
              <HistoryNotice
                message={
                  receipts.length && receiptFilter
                    ? `No ${receiptFilter} receipts.`
                    : "No scanned receipts yet."
                }
              />
            }
            renderItem={({ item: receipt }) => (
              <View
                className={`gap-3 rounded-2xl border px-4 py-3 ${
                  receipt.entry.downloadFailed
                    ? "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40"
                    : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800"
                }`}
              >
                <View
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={`Receipt status: ${receiptColor(receipt)}${receipt.entry.downloadFailed ? ", items failed to load" : ""}`}
                  className={`absolute left-2 top-2 z-10 h-3 w-3 rounded-full ${
                    receiptColor(receipt) === "red"
                      ? "bg-red-500"
                      : receiptColor(receipt) === "green"
                        ? "bg-green-500"
                        : "bg-yellow-400"
                  }`}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => openReceipt(receipt.entry.id)}
                  className="flex-row items-center gap-3 active:opacity-75"
                >
                  <View className="flex-1 gap-1">
                    <Text
                      className={`text-base font-semibold ${
                        receipt.entry.downloadFailed
                          ? "text-red-700 dark:text-red-300"
                          : "text-ink dark:text-white"
                      }`}
                    >
                      {receiptTitle(receipt)}
                    </Text>
                    {receipt.meta.date && (
                      <Text className="text-sm text-slate-600 dark:text-slate-300">
                        {receipt.meta.date}
                      </Text>
                    )}
                    {receipt.entry.downloadFailed && (
                      <Text className="text-sm font-medium text-red-700 dark:text-red-300">
                        Items could not be loaded
                      </Text>
                    )}
                  </View>
                  {receipt.meta.total !== undefined && (
                    <Text
                      className={`text-right text-sm font-semibold ${
                        receipt.entry.downloadFailed
                          ? "text-red-700 dark:text-red-300"
                          : "text-pine dark:text-mint"
                      }`}
                    >
                      {formatReceiptAmount(
                        receipt.meta.total,
                        receipt.meta.currency,
                      )}
                    </Text>
                  )}
                </Pressable>
                {receipt.entry.downloadFailed && (
                  <View className="flex-row flex-wrap gap-2">
                    <ReceiptAction
                      label="Open URL"
                      onPress={() => openUrl(receipt.entry.url)}
                    />
                    <ReceiptAction
                      label="Reload"
                      onPress={() =>
                        void dispatch(
                          clearReceiptDownloadFailure(receipt.entry.id),
                        )
                      }
                    />
                    <ReceiptAction
                      label="Delete"
                      destructive
                      onPress={() => confirmDelete(receipt.entry.id)}
                    />
                  </View>
                )}
              </View>
            )}
          />
        )}
      </SafeAreaView>
    </View>
  );
}

function HistoryNotice({ message }: { message: string }) {
  return (
    <Text className="px-3 py-8 text-center text-base text-slate-600 dark:text-slate-300">
      {message}
    </Text>
  );
}

function ReceiptAction({
  label,
  onPress,
  destructive = false,
}: {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={`rounded-xl border px-3 py-2 active:opacity-70 ${
        destructive
          ? "border-red-300 dark:border-red-800"
          : "border-slate-300 dark:border-slate-600"
      }`}
    >
      <Text
        className={`text-sm font-semibold ${
          destructive
            ? "text-red-700 dark:text-red-300"
            : "text-ink dark:text-white"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function HistoryReceiptLoader({
  entry,
  onFailure,
}: {
  entry: ScannedEntry;
  onFailure: (id: string, message: string) => void;
}) {
  const dispatch = useAppDispatch();
  const { id, url } = entry;
  const fail = useCallback(
    (message: string) => onFailure(id, message),
    [id, onFailure],
  );

  function receiveData(data: ReceiptData) {
    void dispatch(storeReceiptData({ id, data }))
      .unwrap()
      .catch((error: unknown) =>
        fail(
          error instanceof Error
            ? error.message
            : "Could not save receipt items.",
        ),
      );
  }

  return <HiddenWebView url={url} onData={receiveData} onError={fail} />;
}
