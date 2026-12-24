import { Pressable, Text } from "react-native";
import type { SortDirection } from "@/types/models";

interface SortableHeaderProps {
  label: string;
  width: number;
  direction?: SortDirection;
  onPress: () => void;
}

export function SortableHeader({
  label,
  width,
  direction,
  onPress,
}: SortableHeaderProps) {
  const directionLabel = direction === "asc" ? "ascending" : "descending";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        direction ? `${label}, sorted ${directionLabel}` : label
      }
      accessibilityState={{ selected: Boolean(direction) }}
      onPress={onPress}
      style={{ width }}
      className={`min-h-12 justify-center px-2 ${direction ? "bg-emerald-100 dark:bg-pine" : ""}`}
    >
      <Text className="text-sm font-bold text-pine dark:text-emerald-100">
        {label}
        {direction ? (direction === "asc" ? " ↑" : " ↓") : ""}
      </Text>
    </Pressable>
  );
}
