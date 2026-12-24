import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { randomUUID } from "expo-crypto";
import { Platform } from "react-native";

const DEVICE_ID_KEY = "mevqr_device_identity_id";

export interface DeviceIdentity {
  deviceId: string;
  name: string;
  platform: "ios" | "android";
  deviceModel?: string;
  osVersion: string;
  appVersion?: string;
}

export async function getDeviceIdentity(): Promise<DeviceIdentity> {
  let deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!deviceId) {
    deviceId = randomUUID();
    await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
  }
  const platform = Platform.OS === "ios" ? "ios" : "android";
  return {
    deviceId,
    name: `mevqr ${platform}`,
    platform,
    osVersion: String(Platform.Version),
    appVersion: Constants.expoConfig?.version,
  };
}
