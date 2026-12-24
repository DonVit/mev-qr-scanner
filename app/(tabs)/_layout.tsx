import { Tabs } from "expo-router";

export const unstable_settings = {
  anchor: "search",
};

export default function ToolbarLayout() {
  return (
    <Tabs
      backBehavior="initialRoute"
      tabBar={() => null}
      screenOptions={{ headerShown: false, lazy: true }}
    >
      <Tabs.Screen name="search" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="scanner" />
    </Tabs>
  );
}
