import { router, useGlobalSearchParams, usePathname } from "expo-router";
import ReceiptText from "lucide-react-native/icons/receipt-text";
import ScanQrCode from "lucide-react-native/icons/scan-qr-code";
import Search from "lucide-react-native/icons/search";
import { GoogleAuthButton } from "@/components/ui/GoogleAuthButton";
import { Pressable, useColorScheme, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const destinations = [
  { source: "search", path: "/search", label: "Search", Icon: Search },
  { source: "history", path: "/history", label: "Receipts", Icon: ReceiptText },
  { source: "scanner", path: "/scanner", label: "Scanner", Icon: ScanQrCode },
] as const;

export function NavigationToolbar() {
  const pathname = usePathname();
  const { source } = useGlobalSearchParams<{ source?: string }>();
  const dark = useColorScheme() === "dark";
  const [activeColor, inactiveColor] = dark
    ? ["#C7F17B", "#CBD5E1"]
    : ["#135243", "#475569"];
  const isReceipt = pathname.startsWith("/receipt/");
  const selected =
    destinations.find((tab) =>
      isReceipt ? tab.source === source : tab.path === pathname,
    ) ?? destinations[0];

  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ backgroundColor: dark ? "#0F172A" : "#FFFFFF" }}
    >
      <View className="flex-row border-b border-slate-200 dark:border-slate-700">
        {destinations.map(({ path, label, Icon }) => {
          const focused = path === selected.path;
          return (
            <Pressable
              key={path}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              className="min-h-12 flex-1 items-center justify-center active:opacity-70"
              onPress={() => {
                if (isReceipt) router.dismissTo(path);
                else if (path !== pathname) router.navigate(path);
              }}
            >
              <View
                className={
                  "h-9 w-14 items-center justify-center rounded-xl " +
                  (focused ? "bg-emerald-100 dark:bg-pine" : "")
                }
              >
                <Icon
                  accessible={false}
                  color={focused ? activeColor : inactiveColor}
                  size={23}
                />
              </View>
            </Pressable>
          );
        })}
        <GoogleAuthButton />
      </View>
    </SafeAreaView>
  );
}
