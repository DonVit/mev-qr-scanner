import { Alert, Linking, Text, View } from "react-native";
import { ActionButton } from "@/components/ui/ActionButton";

interface ErrorMessageProps {
  message: string;
  onBack?: () => void;
  backLabel?: string;
  url?: string;
}

export function ErrorMessage({
  message,
  onBack,
  backLabel = "Back to Scanner",
  url,
}: ErrorMessageProps) {
  return (
    <View className="gap-4 rounded-3xl bg-white p-5 dark:bg-slate-800">
      <Text
        accessibilityRole="alert"
        className="text-lg font-semibold text-ink dark:text-white"
      >
        {message}
      </Text>
      {onBack && <ActionButton label={backLabel} onPress={onBack} />}
      {url && (
        <ActionButton
          label="Open in Browser"
          secondary
          onPress={() => {
            void Linking.openURL(url).catch(() =>
              Alert.alert("Could not open the browser."),
            );
          }}
        />
      )}
    </View>
  );
}
