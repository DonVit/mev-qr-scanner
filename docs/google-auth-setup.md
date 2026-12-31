# Google sign-in setup

The app uses `expo-auth-session` with the `mevqr://` redirect scheme. Use a custom development build for OAuth testing; Expo Go's shared proxy redirect can cause `redirect_uri_mismatch` and is not a reliable test target for this native flow.

## Google Cloud configuration

Create OAuth client IDs for Android, iOS, and Web in the same Google Cloud project:

- Android package name: `md.mevqr.app`
- Android SHA-1: use the certificate for the build you install. For a local debug build, inspect `%USERPROFILE%\.android\debug.keystore`; for EAS builds, use the EAS Android credentials.
- iOS bundle identifier: `md.mevqr.app`
- Web client: use the Web application client ID for the app's web platform, if enabled.

Set the three client IDs in the project-root `.env` using the names shown in `.env.example`. Set `GOOGLE_OAUTH_CLIENT_IDS` in `backend/.env` to the same IDs, comma-separated. Restart the API container after changing its environment.

## Build and launch

Install Android Studio and its SDK, Platform-Tools, and Build-Tools, then run:

```bash
npx expo run:android
```

This creates/installs the native development app. Start Expo for that app with:

```bash
npx expo start --dev-client --tunnel
```

Open the development build on the device or emulator and connect it to the dev server. Do not use the Expo Go app for this OAuth redirect flow.
