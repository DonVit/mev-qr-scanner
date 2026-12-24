import { router } from "expo-router";
import { View } from "react-native";
import { ErrorMessage } from "@/components/ui/ErrorMessage";

export default function NotFoundScreen() {
  return (
    <View className="flex-1 justify-center bg-paper p-5 dark:bg-slate-950">
      <ErrorMessage
        message="This screen could not be found."
        onBack={() => router.replace("/search")}
        backLabel="Back to Search"
      />
    </View>
  );
}
