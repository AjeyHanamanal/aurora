# Aurora Stream

Aurora Stream is an Expo and React Native app for Android and iOS. In Phase 3C, the splash and two-column home grid share channel metadata and live status from the Express API. The API's channel configuration supplies the six development channels.

## Windows setup

Use Node.js 22.13 or newer, npm, and an Expo Go build compatible with SDK 58. Open two PowerShell windows in the AuroraStream repository.

### Start the backend

```powershell
Set-Location 'C:\Users\Admin\Desktop\AURORA\AuroraStream\backend'
npm.cmd ci
if (!(Test-Path -LiteralPath '.env')) { Copy-Item '.env.example' '.env' }
notepad.exe .env
```

Set `YOUTUBE_API_KEY` in **backend/.env** and save it. Leave `PORT=5000` for local development, then run:

```powershell
npm.cmd run dev
```

Express listens on all available interfaces by default. Use `ipconfig` to find the IPv4 address for the Wi-Fi adapter connected to the same network as your phone. On the phone, open `http://YOUR_PC_IPV4:5000/api/health` in a browser. Expect `status: "ok"` and `youtubeConfigured: true`. If the page fails to open, confirm both devices are on the same network and Windows Firewall allows Node.js or TCP 5000 on that private network. Guest Wi-Fi may isolate connected devices.

### Start the mobile app

In the second window:

```powershell
Set-Location 'C:\Users\Admin\Desktop\AURORA\AuroraStream'
npm.cmd ci
if (!(Test-Path -LiteralPath '.env')) { Copy-Item '.env.example' '.env' }
notepad.exe .env
```

Set `EXPO_PUBLIC_API_BASE_URL=http://YOUR_PC_IPV4:5000` in the **root .env**. Replace `YOUR_PC_IPV4` with the address from `ipconfig`, and save.

```powershell
npx.cmd expo start --lan
```

On Android, scan the QR code in Expo Go. On iOS, scan it with the Camera app and open it in Expo Go. If the phone or Expo Go build cannot reach the LAN HTTP API, use a trusted HTTPS development endpoint. Release builds require HTTPS. Expo includes `EXPO_PUBLIC_` values in the app bundle, so keep the YouTube API key in the backend only. [Expo environment variables](https://docs.expo.dev/guides/environment-variables/)

### Verify on the phone

- Open the app. The splash advances after about 1.8 seconds even if the API is still responding. The home screen should show the configured channels once the API responds.
- Tap **Refresh** or pull down. Leave the app open for about a minute to see automatic refresh. Background the app and return to check that it refreshes immediately.
- Stop the backend and refresh. Existing cards should remain and lose their confirmed status. Restart the backend and retry. A fresh launch while the backend is down should offer a retry without showing placeholder channel data.

## Checks

| Command from the repository root | Purpose |
| --- | --- |
| `npm.cmd test` | Mocked frontend API and channel presentation tests |
| `npm.cmd --prefix backend test` | Existing mocked backend tests |
| `npx.cmd tsc --noEmit` | TypeScript checking |
| `npm.cmd run lint` | Expo ESLint checks |
| `npx.cmd expo-doctor` | Expo configuration and dependency diagnostics |

See [Architecture](docs/ARCHITECTURE.md), [development plan](docs/DEVELOPMENT_PLAN.md), [project status and test results](docs/PROJECT_STATUS.md), and [requirements](docs/REQUIREMENTS.md). Phase 4A playback is pending approval. The Android package and iOS bundle ID are provisionally `com.aurorastream.app`.
