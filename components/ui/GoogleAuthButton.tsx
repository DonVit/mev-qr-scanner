import AsyncStorage from "@react-native-async-storage/async-storage";
import * as AuthSession from "expo-auth-session";
import * as Google from "expo-auth-session/providers/google";
import * as WebBrowser from "expo-web-browser";
import UserRound from "lucide-react-native/icons/user-round";
import { useEffect, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { backendGoogleLogin } from "@/utils/backendApi";

WebBrowser.maybeCompleteAuthSession();
const USER_KEY = "mevqr_authenticated_user";

export function GoogleAuthButton() {
  const [userName, setUserName] = useState<string | null>(null);
  const [request, response, promptAsync] = Google.useAuthRequest({
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    androidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    redirectUri: AuthSession.makeRedirectUri({ scheme: "mevqr" }),
    scopes: ["openid", "profile", "email"],
  });

  useEffect(() => {
    void AsyncStorage.getItem(USER_KEY).then((value) => {
      if (value) setUserName((JSON.parse(value) as { name: string }).name);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (response?.type !== "success") return;
    const idToken = response.authentication?.idToken;
    if (!idToken) {
      Alert.alert("Google sign-in did not return an ID token.");
      return;
    }
    void backendGoogleLogin(idToken).then(async ({ user }) => {
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
      await AsyncStorage.setItem("mevqr_google_id_token", idToken);
      setUserName(user.name);
    }).catch(() => Alert.alert("Google sign-in failed", "Please try again."));
  }, [response]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={userName ? `Authenticated as ${userName}` : "Sign in with Google"}
      disabled={!request}
      onPress={() => void promptAsync()}
      className="min-h-12 flex-1 flex-row items-center justify-center gap-2 active:opacity-70"
    >
      <View className="h-9 max-w-full flex-row items-center justify-center gap-2 rounded-xl px-2">
        <UserRound color="#4285F4" size={21} />
        {userName ? <Text numberOfLines={1} className="max-w-28 text-xs font-medium text-slate-700 dark:text-slate-200">{userName}</Text> : null}
      </View>
    </Pressable>
  );
}
