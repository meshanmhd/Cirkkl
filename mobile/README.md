# Cirkkl Mobile (Expo)

Standalone React Native (Expo + Expo Router) mobile app for Cirkkl. It lives outside the root `pnpm` workspace so it does not affect `apps/web` or `apps/api`.

## Prerequisites

- Node.js 20+
- `pnpm` (or `npm`)
- [Expo Go](https://expo.dev/go) installed on your Android/iOS phone (on the same Wi-Fi network as your PC)

## 1. Install Dependencies (Standalone)

Run inside `mobile/` with `--ignore-workspace` so `pnpm` does not link to the monorepo root:

```bash
cd mobile
pnpm install --ignore-workspace
```

*(Or use `npm install` inside `mobile/`.)*

## 2. Environment Setup

Copy `.env.example` to `.env` if needed and set `EXPO_PUBLIC_API_URL` to your PC's local Wi-Fi IP address (or deployed API URL):

```env
EXPO_PUBLIC_API_URL=http://<your-pc-local-ip>:3001
```

> **Important:** `localhost` / `127.0.0.1` will **not** work on a physical phone because it refers to the phone itself.
> On Windows, run `ipconfig` in Command Prompt/PowerShell and use your IPv4 Address (e.g. `192.168.1.42`).

## 3. Run the App

Start the Cirkkl API first (`pnpm dev:api` from the repo root), then start Expo:

```bash
cd mobile
npx expo start
```

Scan the QR code in the terminal using **Expo Go** (Android) or the Camera app (iOS).

## 4. Build an Android APK with EAS

To build an installable APK later using Expo Application Services (EAS):

```bash
npm install -g eas-cli
eas login
cd mobile
eas build:configure
eas build -p android --profile preview
```

This generates an APK download link you can install directly on Android devices.
