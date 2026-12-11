# PNS Media

PNS Media is an Expo and React Native app for Android and iOS. In Phase 3C, the splash and two-column home grid share channel metadata and live status from the Express API. The API's channel configuration supplies the six verified permanent channels.

## Phase 4 channel playback

Tap a dashboard card to open its player. PNS Media uses the official YouTube player, starts a verified embeddable broadcast when available, and falls back to an eligible recorded video. Use the official Play control if autoplay is blocked. **Latest Videos** only contains verified public, embeddable videos from the selected channel. It may be empty for channels with no eligible recordings.

Vistara News Live is the first configured channel. Profile images, names, descriptions, subscriber counts, and videos are fetched from the YouTube Data API. [Phase 4 audit](docs/PHASE_4_AUDIT.md) · [Backend API and quotas](backend/README.md)

## Phase 3D navigation and layout

The branded welcome screen displays the current verified live count and waits for a tap anywhere on the page. From the channel grid, the top-left arrow and the fixed bottom **Home** button both return to welcome. Android Back and the supported iOS back gesture use the same stack history.

Portrait keeps two columns. Wide landscape uses three when there is room at the current text size. The channel list scrolls independently of the safe-area header and footer.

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

### Reconnect Expo Go after changing Wi-Fi

1. Connect the phone and PC to the same trusted Wi-Fi. On the PC, run `ipconfig` and update the root `.env` if the Wi-Fi IPv4 address changed. Restart Metro from the project root with `npx.cmd expo start` and scan its current QR code in Expo Go. If Metro offers a different port, use the port printed with the new QR code for the tests below.
2. In the phone's browser, open `http://YOUR_PC_IPV4:8081/status` and `http://YOUR_PC_IPV4:5000/api/health`. Metro should return `packager-status:running`. The API should return `status: "ok"`. Test both from the phone, since the same URLs can work on the PC even when the phone cannot reach them.
3. If either URL fails only on the phone, check for guest-network isolation and run `Get-NetConnectionProfile` on the PC. If this is your trusted home network, use **Settings → Network & internet → Wi-Fi → your network → Network profile type → Private**. In **Windows Defender Firewall with Advanced Security**, allow inbound TCP for your Node.js executable on the affected port, scoped to the **Private** profile and **Local subnet** remote addresses. Keep Windows Firewall enabled. Retry both URLs before scanning again.
4. If both URLs work but Expo Go still fails, check that the installed Expo Go supports SDK 58 and restart Metro once with `npx.cmd expo start --clear`. If the network prevents LAN access, `npx.cmd expo start --tunnel` can expose Metro separately. The phone still needs a reachable backend configured through `EXPO_PUBLIC_API_BASE_URL`, such as an explicitly configured HTTPS development endpoint.

### Verify on the phone

- Open the app and wait several seconds. The welcome screen should stay in place and update the live count when verified data arrives. Tap anywhere to open the channels, including while the API is still responding.
- Try **Home**, the top-left arrow and your device's Back action. Reopen the grid several times. Rotate the phone, increase the system font size and scroll to the last card. The bottom button should stay visible above the system navigation area.
- Tap **Refresh** or pull down. Leave the app open for about a minute to see automatic refresh. Background the app and return to check that it refreshes immediately.
- Stop the backend and refresh. Existing cards should remain and lose their confirmed status. Restart the backend and retry. A fresh launch while the backend is down should offer a retry without showing placeholder channel data.

### Verify scrolling in Expo Web

From the repository root, run `npx.cmd expo start --web`. In Chrome DevTools, enable the device toolbar and choose the Galaxy Z Fold 6 preset or enter **412 × 968** in Responsive mode.

- In the device toolbar, select **Fit to window** if **100%** crops the bottom of the device preview. The preview zoom changes how much of the emulated screen fits in your browser workspace. The logical app viewport remains 412 × 968.
- Open the channel page. If all six cards fit, the grid has no content to scroll. To test scrolling, keep the width at 412 and reduce the height to 568. Wheel, swipe, or trackpad-scroll over the cards. The last row should come into view while the header and Home stay put.
- Return to the taller viewport or rotate the preview. Check that Refresh and Home stay visible and that none of the cards extend past the sides.

## Web production hosting

Expo exports PNS Media as a single-page app. Set `EXPO_PUBLIC_API_BASE_URL` to the release HTTPS API before exporting. Serve the exported directory over HTTPS and configure the web host to serve `index.html` for client routes such as `/home` and `/channel/sampoorna-news`. Serve actual assets directly and set `WEB_ALLOWED_ORIGINS` on the production Express API to include the web origin. The existing Express service supplies channel data separately. [Expo web publishing](https://docs.expo.dev/guides/publishing-websites/)

If you see a Metro module ID error during development, stop the Metro process for this project, then run `npx.cmd expo start --clear` and reload the page using the URL printed by the new process. If an error returns, capture both the first Metro terminal error and the browser console stack, with the route and any file change that preceded it.

## Checks

| Command from the repository root | Purpose |
| --- | --- |
| `npm.cmd test` | Mocked frontend API and channel presentation tests |
| `npm.cmd --prefix backend test` | Existing mocked backend tests |
| `npx.cmd tsc --noEmit` | TypeScript checking |
| `npm.cmd run lint` | Expo ESLint checks |
| `npx.cmd expo-doctor` | Expo configuration and dependency diagnostics |

See [Architecture](docs/ARCHITECTURE.md), [development plan](docs/DEVELOPMENT_PLAN.md), [project status and test results](docs/PROJECT_STATUS.md), and [requirements](docs/REQUIREMENTS.md). Phase 4 adds playback; native device and signed-build acceptance checks remain. The Android package and iOS bundle ID are provisionally `com.aurorastream.app`.
