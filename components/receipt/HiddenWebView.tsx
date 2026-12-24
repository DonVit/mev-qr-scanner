import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { WEBVIEW_TIMEOUT_MS } from "@/constants/config";
import type { ReceiptData } from "@/types/models";
import { extractReceiptData } from "@/utils/extractReceiptData";
import { isReceiptOrigin } from "@/utils/parseReceiptUrl";
import { parseWebViewMessage } from "@/utils/parseWebViewMessage";

interface HiddenWebViewProps {
  url: string;
  onData: (data: ReceiptData) => void;
  onError: (message: string) => void;
}

const loadError = "Could not load the receipt.";
const parseError = "Could not extract receipt items";

export function HiddenWebView({ url, onData, onError }: HiddenWebViewProps) {
  const webView = useRef<WebView<unknown>>(null);
  const loaded = useRef(false);
  const settled = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (settled.current) return;
      settled.current = true;
      onError(loaded.current ? parseError : "Receipt loading timed out.");
    }, WEBVIEW_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [onError]);

  function fail(message: string) {
    if (settled.current) return;
    settled.current = true;
    onError(message);
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { opacity: 0 }]}
    >
      <WebView<unknown>
        ref={webView}
        source={{ uri: url }}
        originWhitelist={["*"]}
        onShouldStartLoadWithRequest={(request) => {
          if (request.url === "about:blank" || isReceiptOrigin(request.url))
            return true;
          if (request.isTopFrame !== false) fail(loadError);
          return false;
        }}
        javaScriptCanOpenWindowsAutomatically={false}
        setSupportMultipleWindows={false}
        mixedContentMode="never"
        allowFileAccess={false}
        onLoad={({ nativeEvent }) => {
          if (settled.current || nativeEvent.url === "about:blank") return;
          if (!isReceiptOrigin(nativeEvent.url)) {
            fail(loadError);
            return;
          }
          loaded.current = true;
          webView.current?.injectJavaScript(extractReceiptData);
        }}
        onError={() => fail(loadError)}
        onHttpError={() => fail(loadError)}
        onContentProcessDidTerminate={() => fail(loadError)}
        onRenderProcessGone={() => fail(loadError)}
        onMessage={({ nativeEvent }) => {
          if (settled.current || !isReceiptOrigin(nativeEvent.url)) return;
          const data = parseWebViewMessage(nativeEvent.data);
          if (!data) {
            fail(parseError);
            return;
          }
          settled.current = true;
          onData(data);
        }}
      />
    </View>
  );
}
