/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */

import AsyncStorage from "@react-native-async-storage/async-storage";
import { configureStore } from "@reduxjs/toolkit";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Provider } from "react-redux";
import HistoryScreen from "@/app/(tabs)/history";
import SearchScreen from "@/app/(tabs)/search";
import ReceiptScreen from "@/app/receipt/[id]";
import receipts, {
  hydrateReceipts,
  storeReceiptData,
  storeScan,
} from "@/store/slices/receiptsSlice";
import type { ReceiptData } from "@/types/models";
import { formatReceiptAmount } from "@/utils/formatReceiptAmount";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);
jest.mock("expo-crypto", () => {
  let id = 0;
  return { randomUUID: () => "receipt-" + ++id };
});
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual<typeof import("react")>("react");
  return {
    router: { push: jest.fn() },
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
    useLocalSearchParams: jest.fn(),
  };
});
jest.mock("@/components/receipt/HiddenWebView", () => {
  const { createElement: mockCreateElement } =
    jest.requireActual<typeof import("react")>("react");
  const { Pressable } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    HiddenWebView: ({ onData }: { onData: (data: ReceiptData) => void }) =>
      mockCreateElement(Pressable, {
        testID: "receipt-loader",
        onPress: () =>
          onData({
            date: "2026-11-07",
            receiptNumber: "0042",
            total: 15,
            items: [
              {
                index: 1,
                name: "Pâine albă",
                qty: 1,
                unitPrice: 15,
                total: 15,
              },
            ],
          }),
      }),
  };
});

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

test("searches and charts a backfilled lookup receipt with a cached receipt", async () => {
  const store = configureStore({ reducer: { receipts } });
  await store.dispatch(hydrateReceipts()).unwrap();
  const earlier = await store
    .dispatch(
      storeScan(
        "https://sift-mev.sfs.md/receipt/0123456789ABCDEF0123456789ABCDEF",
      ),
    )
    .unwrap();
  const later = await store
    .dispatch(
      storeScan("https://sift-mev.sfs.md/receipt/H123456789/20/43/2026-12-17"),
    )
    .unwrap();
  await store
    .dispatch(
      storeReceiptData({
        id: later.id,
        data: {
          items: [
            {
              index: 1,
              name: "PAINE ALBA",
              qty: 1,
              unitPrice: 20,
              total: 20,
            },
          ],
        },
      }),
    )
    .unwrap();

  await render(
    <Provider store={store}>
      <SearchScreen />
    </Provider>,
  );
  expect(screen.getByText("Search items")).toBeOnTheScreen();
  expect(screen.queryByText("Receipt #42")).toBeNull();
  await fireEvent.changeText(
    screen.getByLabelText("Search for an item"),
    "paine",
  );
  expect(screen.getByText("PAINE ALBA")).toBeOnTheScreen();
  expect(screen.getByText("2026-12-17")).toBeOnTheScreen();
  expect(screen.queryByText("Price history")).toBeNull();

  await fireEvent.press(screen.getByTestId("receipt-loader"));
  const backfilled = await screen.findByText("Pâine albă");
  expect(screen.getByText("Price history")).toBeOnTheScreen();
  const chart = screen.getByRole("adjustable", {
    name: "Unit price history for PAINE ALBA",
  });
  expect(chart).toHaveProp("accessibilityValue", {
    text: "2026-12-17, " + formatReceiptAmount(20, "MDL"),
  });
  await fireEvent(chart, "accessibilityAction", {
    nativeEvent: { actionName: "decrement" },
  });
  expect(chart).toHaveProp("accessibilityValue", {
    text: "2026-11-07, " + formatReceiptAmount(15, "MDL"),
  });
  await fireEvent.press(backfilled);
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/receipt/[id]",
    params: { id: earlier.id, source: "search" },
  });
  const reopened = configureStore({ reducer: { receipts } });
  await reopened.dispatch(hydrateReceipts()).unwrap();
  expect(reopened.getState().receipts.entries[0]).toMatchObject({
    id: earlier.id,
    data: { date: "2026-11-07", receiptNumber: "0042", total: 15 },
  });
});

test("lists receipts on their own screen and opens a receipt from the list", async () => {
  const store = configureStore({ reducer: { receipts } });
  await store.dispatch(hydrateReceipts()).unwrap();
  const entry = await store
    .dispatch(
      storeScan("https://sift-mev.sfs.md/receipt/H123456789/15/42/2026-11-07"),
    )
    .unwrap();

  await render(
    <Provider store={store}>
      <HistoryScreen />
    </Provider>,
  );

  expect(screen.queryByLabelText("Search for an item")).toBeNull();
  await fireEvent.press(screen.getByText("Receipt #42"));
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/receipt/[id]",
    params: { id: entry.id, source: "history" },
  });
});

test("displays the details loaded from a short SFS link", async () => {
  const store = configureStore({ reducer: { receipts } });
  await store.dispatch(hydrateReceipts()).unwrap();
  const entry = await store
    .dispatch(
      storeScan(
        "https://sift-mev.sfs.md/receipt/0123456789ABCDEF0123456789ABCDEF",
      ),
    )
    .unwrap();
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: entry.id });

  await render(
    <Provider store={store}>
      <ReceiptScreen />
    </Provider>,
  );
  expect(screen.getByText("Loading receipt…")).toBeOnTheScreen();
  expect(screen.queryByText("Receipt #0042")).toBeNull();

  await fireEvent.press(screen.getByTestId("receipt-loader"));
  expect(await screen.findByText("Receipt #0042")).toBeOnTheScreen();
  expect(screen.getByText("2026-11-07")).toBeOnTheScreen();
  expect(screen.getByText("Pâine albă")).toBeOnTheScreen();
  expect(screen.getAllByText(formatReceiptAmount(15, "MDL"))).toHaveLength(2);
});
