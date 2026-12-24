import { ActivityIndicator, Text, View } from "react-native";

export function LoadingOverlay({ message }: { message: string }) {
  return (
    <View
      className="items-center gap-3 px-5 py-10"
      accessibilityLiveRegion="polite"
    >
      <ActivityIndicator />
      <Text className="text-base text-slate-600 dark:text-slate-300">
        {message}
      </Text>
    </View>
  );
}
