/** @jest-environment-options {"customExportConditions":["node","node-addons"]} */

import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { PermissionStatus, useCameraPermissions } from "expo-camera";
import { router } from "expo-router";
import { Alert, Linking } from "react-native";
import { QRScanner } from "@/components/scanner/QRScanner";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { storeScan } from "@/store/slices/receiptsSlice";

jest.mock("expo-camera", () => {
  const { createElement: mockCreateElement } =
    jest.requireActual<typeof import("react")>("react");
  const { View } =
    jest.requireActual<typeof import("react-native")>("react-native");
  return {
    CameraView: (props: object) =>
      mockCreateElement(View, { ...props, testID: "camera" }),
    PermissionStatus: {
      UNDETERMINED: "undetermined",
      GRANTED: "granted",
      DENIED: "denied",
    },
    useCameraPermissions: jest.fn(),
  };
});
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual<typeof import("react")>("react");
  return {
    router: { push: jest.fn() },
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
  };
});
jest.mock("@/hooks/useAppDispatch", () => ({ useAppDispatch: jest.fn() }));
jest.mock("@/store/slices/receiptsSlice", () => ({ storeScan: jest.fn() }));

function setPermission(status: PermissionStatus, canAskAgain: boolean) {
  const permission = {
    status,
    canAskAgain,
    granted: status === PermissionStatus.GRANTED,
    expires: "never" as const,
  };
  const request = jest.fn().mockResolvedValue(permission);
  jest
    .mocked(useCameraPermissions)
    .mockReturnValue([permission, request, request]);
  return request;
}

afterEach(() => jest.restoreAllMocks());

test("requests permission on first launch", async () => {
  const request = setPermission(PermissionStatus.UNDETERMINED, true);
  await render(<QRScanner />);
  expect(request).toHaveBeenCalledTimes(1);
});

test("offers system settings after camera access is denied", async () => {
  setPermission(PermissionStatus.DENIED, false);
  const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue();
  await render(<QRScanner />);
  await fireEvent.press(screen.getByRole("button", { name: "Open Settings" }));
  expect(openSettings).toHaveBeenCalledTimes(1);
});

test.each([
  "https://sift-mev.sfs.md/receipt/H123456789/12.50/0042/2026-12-17",
  "https://sift-mev.sfs.md/receipt/0123456789ABCDEF0123456789ABCDEF",
])("opens the receipt after scanning %s", async (url) => {
  setPermission(PermissionStatus.GRANTED, true);
  const dispatch = jest.fn().mockReturnValue({
    unwrap: () => Promise.resolve({ id: "saved-receipt" }),
  });
  jest.mocked(useAppDispatch).mockReturnValue(dispatch);
  await render(<QRScanner />);

  await fireEvent(screen.getByTestId("camera"), "barcodeScanned", {
    data: url,
  });

  expect(storeScan).toHaveBeenCalledWith(url);
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/receipt/[id]",
    params: { id: "saved-receipt", source: "scanner" },
  });
});

test("ignores unrelated codes and unlocks when the malformed receipt alert is dismissed", async () => {
  setPermission(PermissionStatus.GRANTED, true);
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  await render(<QRScanner />);
  const scan = (data: string) =>
    fireEvent(screen.getByTestId("camera"), "barcodeScanned", { data });

  await scan("https://example.com");
  expect(alert).not.toHaveBeenCalled();

  const malformed = "https://mev.sfs.md/receipt-verifier/missing";
  await scan(malformed);
  await scan(malformed);
  expect(alert).toHaveBeenCalledTimes(1);
  expect(alert.mock.calls[0][0]).toBe("Not a valid SFS receipt QR code.");
  const dismiss = alert.mock.calls[0][2]?.[0]?.onPress;
  if (!dismiss) throw new Error("The alert has no dismissal callback");
  await act(() => {
    dismiss();
  });
  await scan(malformed);
  expect(alert).toHaveBeenCalledTimes(2);
});
