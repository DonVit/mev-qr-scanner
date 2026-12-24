import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HiddenWebView } from "@/components/receipt/HiddenWebView";
import { ReceiptHeader } from "@/components/receipt/ReceiptHeader";
import { ReceiptTable } from "@/components/receipt/ReceiptTable";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { LoadingOverlay } from "@/components/ui/LoadingOverlay";
import { ActionButton } from "@/components/ui/ActionButton";
import { ReceiptStorageGate } from "@/components/ui/ReceiptStorageGate";
import { WEBVIEW_RETRY_DELAY_MS } from "@/constants/config";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { useAppSelector } from "@/hooks/useAppSelector";
import {
  clearReceiptDownloadFailure,
  markReceiptDownloadFailed,
  selectEntryById,
  storeReceiptData,
} from "@/store/slices/receiptsSlice";
import type { ReceiptData, ReceiptMeta, ScannedEntry } from "@/types/models";
import { mergeReceiptMeta, parseReceiptUrl } from "@/utils/parseReceiptUrl";

export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useAppSelector((state) => selectEntryById(state, id));
  const meta = entry && parseReceiptUrl(entry.url);
  return (
    <ReceiptStorageGate>
      <View className="flex-1 bg-paper dark:bg-slate-950">
        <SafeAreaView edges={["left", "right", "bottom"]} style={{ flex: 1 }}>
          {entry && meta ? (
            <ReceiptDetail key={entry.id} entry={entry} meta={meta} />
          ) : (
            <View className="flex-1 justify-center p-5">
              <ErrorMessage message="Receipt not found." />
            </View>
          )}
        </SafeAreaView>
      </View>
    </ReceiptStorageGate>
  );
}

interface ReceiptDetailProps {
  entry: ScannedEntry;
  meta: ReceiptMeta;
}

function ReceiptDetail({ entry, meta }: ReceiptDetailProps) {
  const dispatch = useAppDispatch();
  const [fetchedData, setFetchedData] = useState<ReceiptData>();
  const [error, setError] = useState<string>();
  const [saveFailed, setSaveFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const data = entry.data ?? fetchedData;
  const details = mergeReceiptMeta(meta, data);

  useEffect(() => {
    if (data || !error) return;
    const timer = setTimeout(() => {
      setError(undefined);
      setRetry((value) => value + 1);
      void dispatch(clearReceiptDownloadFailure(entry.id));
    }, WEBVIEW_RETRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [data, dispatch, entry.id, error]);

  function handleLoadError(message: string) {
    setError(message);
    void dispatch(markReceiptDownloadFailed({ id: entry.id, message }));
  }

  function reload() {
    setError(undefined);
    setRetry((value) => value + 1);
    void dispatch(clearReceiptDownloadFailure(entry.id));
  }

  function receiveData(data: ReceiptData) {
    setFetchedData(data);
    void dispatch(storeReceiptData({ id: entry.id, data }))
      .unwrap()
      .catch(() => setSaveFailed(true));
  }

  return (
    <View className="flex-1">
      {!data && !error && (
        <HiddenWebView
          key={retry}
          url={entry.url}
          onData={receiveData}
          onError={handleLoadError}
        />
      )}
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <ReceiptHeader meta={details} data={data} />
        {data ? (
          <>
            <ReceiptTable
              data={data}
              currency={details.currency}
              total={details.total}
            />
            {saveFailed && !entry.data && (
              <Text className="text-sm text-slate-600 dark:text-slate-300">
                These items could not be saved to receipts.
              </Text>
            )}
          </>
        ) : error ? (
          <View className="gap-3">
            <ErrorMessage
              message={`${error} The URL is saved. Retrying automatically in 60 seconds while this screen is open.`}
              url={entry.url}
            />
            <ActionButton label="Reload now" onPress={reload} secondary />
          </View>
        ) : (
          <LoadingOverlay message="Loading receipt…" />
        )}
      </ScrollView>
    </View>
  );
}
