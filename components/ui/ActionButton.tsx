import { Pressable, Text } from "react-native";

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  secondary?: boolean;
}

export function ActionButton({ label, onPress, secondary }: ActionButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      className={
        secondary
          ? "min-h-12 items-center justify-center rounded-2xl border border-slate-300 px-5 py-3 active:opacity-70 dark:border-slate-600"
          : "min-h-12 items-center justify-center rounded-2xl bg-pine px-5 py-3 active:opacity-70 dark:bg-mint"
      }
      onPress={onPress}
    >
      <Text
        className={
          secondary
            ? "text-center text-base font-semibold text-pine dark:text-mint"
            : "text-center text-base font-semibold text-white dark:text-ink"
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}
