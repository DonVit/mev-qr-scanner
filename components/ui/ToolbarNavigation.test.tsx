/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */

import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  fireEvent,
  renderRouter,
  screen,
  testRouter,
} from "expo-router/testing-library";
import { Text } from "react-native";
import ToolbarLayout, { unstable_settings } from "@/app/(tabs)/_layout";
import RootLayout from "@/app/_layout";
import LaunchScreen from "@/app/index";
import ReceiptScreen from "@/app/receipt/[id]";
import { STORAGE_KEY } from "@/constants/config";
import { saveReceiptData } from "@/utils/storage";

jest.mock("../../global.css", () => ({}));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);
jest.mock("@/components/receipt/HiddenWebView", () => ({
  HiddenWebView: () => null,
}));

test("starts on Search and switches among the three toolbar destinations", async () => {
  await AsyncStorage.setItem(
    STORAGE_KEY,
    JSON.stringify([
      {
        id: "42",
        url: "https://sift-mev.sfs.md/receipt/H123456789/15/42/2026-11-07",
        timestamp: "2026-11-07T11:00:00.000Z",
      },
    ]),
  );
  await saveReceiptData("42", {
    items: [{ index: 1, name: "Apple", qty: 1, unitPrice: 15, total: 15 }],
  });
  const ScannerScreen = jest.fn(() => <Text>Camera preview</Text>);

  const app = await renderRouter({
    _layout: RootLayout,
    index: LaunchScreen,
    "(tabs)/_layout": { default: ToolbarLayout, unstable_settings },
    "(tabs)/search": () => <Text>Search items</Text>,
    "(tabs)/history": () => <Text>Saved receipts</Text>,
    "(tabs)/scanner": ScannerScreen,
    "receipt/[id]": ReceiptScreen,
  });

  expect(screen).toHavePathname("/search");
  expect(screen.getByLabelText("Search")).toBeSelected();
  expect(ScannerScreen).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByLabelText("Receipts"));
  expect(screen).toHavePathname("/history");
  expect(screen.getByLabelText("Receipts")).toBeSelected();
  expect(ScannerScreen).not.toHaveBeenCalled();

  await testRouter.push("/receipt/42?source=history");
  expect(await screen.findByText("Apple")).toBeOnTheScreen();
  expect(screen.getByLabelText("Receipts")).toBeSelected();
  await testRouter.back("/history");
  expect(screen.getByLabelText("Receipts")).toBeSelected();

  await fireEvent.press(screen.getByLabelText("Scanner"));
  expect(screen).toHavePathname("/scanner");
  expect(screen.getByLabelText("Scanner")).toBeSelected();
  expect(screen.getByText("Camera preview")).toBeOnTheScreen();

  await testRouter.push("/receipt/42?source=scanner");
  expect(screen.getByText("Apple")).toBeOnTheScreen();
  expect(screen.queryByText("Scan Another Receipt")).toBeNull();
  expect(screen.getByLabelText("Scanner")).toBeSelected();
  await fireEvent.press(screen.getByLabelText("Scanner"));
  expect(screen).toHavePathname("/scanner");

  await testRouter.push("/receipt/42?source=scanner");
  await fireEvent.press(screen.getByLabelText("Search"));
  expect(screen).toHavePathname("/search");
  expect(screen.getByLabelText("Search")).toBeSelected();
  expect(app.getRouterState()?.routes.map(({ name }) => name)).not.toContain(
    "receipt/[id]",
  );
});
