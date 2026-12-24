import "../global.css";
import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { Provider } from "react-redux";
import { NavigationToolbar } from "@/components/ui/NavigationToolbar";
import { store } from "@/store";
import { hydrateReceipts } from "@/store/slices/receiptsSlice";

export default function RootLayout() {
  useEffect(() => {
    void store.dispatch(hydrateReceipts());
  }, []);

  return (
    <Provider store={store}>
      <StatusBar style="auto" />
      <View className="flex-1 bg-paper dark:bg-slate-950">
        <NavigationToolbar />
        <Stack screenOptions={{ headerShown: false }} />
      </View>
    </Provider>
  );
}
