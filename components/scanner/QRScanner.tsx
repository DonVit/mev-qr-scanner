import { useCallback, useEffect, useRef, useState } from "react";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import { router, useFocusEffect } from "expo-router";
import { Alert, AppState, Linking, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionButton } from "@/components/ui/ActionButton";
import { LoadingOverlay } from "@/components/ui/LoadingOverlay";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { storeScan } from "@/store/slices/receiptsSlice";
import { isReceiptQrCandidate, parseReceiptUrl } from "@/utils/parseReceiptUrl";

const targetCornerStyles = [
  "left-0 top-0 rounded-tl-3xl border-l-4 border-t-4",
  "right-0 top-0 rounded-tr-3xl border-r-4 border-t-4",
  "bottom-0 left-0 rounded-bl-3xl border-b-4 border-l-4",
  "bottom-0 right-0 rounded-br-3xl border-b-4 border-r-4",
];

export function QRScanner() {
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [focused, setFocused] = useState(false);
  const [inForeground, setInForeground] = useState(
    AppState.currentState !== "background",
  );
  const [processing, setProcessing] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const active = useRef<symbol | null>(null);
  const locked = useRef(false);
  const requested = useRef(false);
  const dispatch = useAppDispatch();

  const unlock = useCallback(() => {
    locked.current = false;
    setProcessing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      active.current = Symbol();
      setFocused(true);
      setCameraError(false);
      unlock();
      return () => {
        active.current = null;
        setFocused(false);
      };
    }, [unlock]),
  );

  const askForCamera = useCallback(() => {
    void requestPermission().catch(() =>
      Alert.alert("Could not request camera permission."),
    );
  }, [requestPermission]);

  useEffect(() => {
    if (
      permission?.status === "undetermined" &&
      !requested.current &&
      focused
    ) {
      requested.current = true;
      askForCamera();
    }
  }, [askForCamera, focused, permission?.status]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setInForeground(state === "active");
      if (state === "active") void getPermission().catch(() => undefined);
    });
    return () => subscription.remove();
  }, [getPermission]);

  async function onBarcodeScanned({ data }: BarcodeScanningResult) {
    const scanFocus = active.current;
    if (!scanFocus || locked.current || !isReceiptQrCandidate(data)) return;

    locked.current = true;
    setProcessing(true);
    if (!parseReceiptUrl(data)) {
      Alert.alert("Not a valid SFS receipt QR code.", undefined, [
        { text: "OK", onPress: unlock },
      ]);
      return;
    }

    try {
      const entry = await dispatch(storeScan(data)).unwrap();
      if (active.current === scanFocus) {
        router.push({
          pathname: "/receipt/[id]",
          params: { id: entry.id, source: "scanner" },
        });
      }
    } catch {
      if (active.current === scanFocus) {
        Alert.alert("Could not save the receipt.", undefined, [
          { text: "OK", onPress: unlock },
        ]);
      }
    }
  }

  if (!permission) {
    return (
      <View className="flex-1 justify-center bg-paper dark:bg-slate-950">
        <LoadingOverlay message="Checking camera permission…" />
      </View>
    );
  }

  if (!permission.granted || cameraError) {
    return (
      <View className="flex-1 justify-center gap-4 bg-paper px-7 dark:bg-slate-950">
        <Text
          accessibilityRole="header"
          className="text-3xl font-bold text-ink dark:text-white"
        >
          {cameraError ? "Camera unavailable" : "Camera access"}
        </Text>
        <Text className="text-base leading-6 text-slate-600 dark:text-slate-300">
          {cameraError
            ? "The camera could not start. Try opening it again."
            : "mevqr needs camera access to read the QR code on your fiscal receipt."}
        </Text>
        {cameraError ? (
          <ActionButton
            label="Try Again"
            onPress={() => setCameraError(false)}
          />
        ) : (
          <>
            {permission.canAskAgain && (
              <ActionButton
                label="Allow Camera Access"
                onPress={askForCamera}
              />
            )}
            {permission.status === "denied" && (
              <ActionButton
                label="Open Settings"
                secondary={permission.canAskAgain}
                onPress={() => {
                  void Linking.openSettings().catch(() =>
                    Alert.alert("Could not open settings."),
                  );
                }}
              />
            )}
          </>
        )}
      </View>
    );
  }

  return (
    <View className="flex-1 bg-ink">
      {focused && inForeground && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={processing ? undefined : onBarcodeScanned}
          onMountError={() => setCameraError(true)}
        />
      )}
      <SafeAreaView
        edges={["left", "right", "bottom"]}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      >
        <View className="flex-1 items-center justify-between px-6 pb-8 pt-6">
          <View className="items-center rounded-3xl bg-ink/90 px-6 py-4">
            <Text
              accessibilityRole="header"
              className="text-2xl font-bold text-white"
            >
              Scan receipt
            </Text>
            <Text className="mt-1 text-center text-sm text-slate-200">
              Align the SFS QR code inside the frame.
            </Text>
          </View>
          <View className="h-64 w-64 max-w-full">
            {targetCornerStyles.map((style) => (
              <View
                key={style}
                className={`absolute h-10 w-10 border-mint ${style}`}
              />
            ))}
          </View>
          <View className="min-h-12 justify-center">
            {processing && (
              <Text
                accessibilityLiveRegion="polite"
                className="rounded-full bg-ink px-4 py-2 text-white"
              >
                Reading receipt…
              </Text>
            )}
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
