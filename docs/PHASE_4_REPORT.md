# PNS Media Phase 4 report

## Audit disposition

The [pre-change audit](PHASE_4_AUDIT.md) records the baseline, confidence, source locations and proposed remedies. No Critical finding was confirmed. H01 was remediated with cache coalescing, write-once refresh work and failure cooldowns. H02 was remediated with persistent caps of 80 configured search calls by default and 9,500 general requests per Pacific quota day. H03 was remediated with the `WEB_ALLOWED_ORIGINS` HTTPS allowlist. M02–M06 and M09 were addressed in the channel, cache, UI and shared API changes. M01 remains because the registry reports three related moderate issues in the Expo fingerprint dependency chain and the proposed automated fix downgrades Expo to SDK 52. M07 remains a future multi-instance concern. M08 requires a hosted HTTPS API, signed builds and native device checks. Source scanning did not identify a credential to rotate.

## Permanent channel verification

| Field | Observed value |
| --- | --- |
| Official name and handle | Vistara News Live, `@vistaranewzlive` |
| Canonical channel ID | `UCcko36LSLlEQRvncSela3NA` |
| Uploads playlist | `UUcko36LSLlEQRvncSela3NA` |
| Profile picture | Official `channels.list` `snippet.thumbnails.high.url` |
| Subscriber visibility | Public per the official response |
| Live availability | One verified and embeddable active broadcast during the smoke test |
| Eligible recent videos | 0 from the current uploads feed |
| Completed broadcasts | 0 discovered. The uploads feed returned an active and an upcoming video. The shared daily search budget was exhausted during the smoke test, so this does not establish that the channel has no archives. |

The backend returned the canonical identity and actual thumbnail. The other five configured channel identities and ordering were preserved. [Official Vistara channel](https://www.youtube.com/@vistaranewzlive)

## API and quota

See the [backend guide](../backend/README.md) for endpoint behavior, limits, request estimates and freshness. A condensed shape of the successful Vistara response is shown below. Titles, viewer counts and image URLs are dynamic and are omitted here for readability.

```json
{
  "ok": true,
  "data": {
    "channel": {
      "id": "vistara-news-live",
      "youtubeChannelId": "UCcko36LSLlEQRvncSela3NA",
      "youtubeHandle": "@vistaranewzlive",
      "name": "Vistara News Live",
      "uploadsPlaylistId": "UUcko36LSLlEQRvncSela3NA",
      "hiddenSubscriberCount": false,
      "status": "live",
      "embeddable": true,
      "isStale": false
    },
    "videos": [],
    "stale": false
  }
}
```

## Phase 4 file changes

The workspace already contained earlier Phase 3D edits. The paths below describe the Phase 4 changes.

| Path | Change and reason |
| --- | --- |
| `package.json`, `package-lock.json` | Added the Expo-selected WebView dependency and updated the lockfile. |
| `backend/.env.example` | Documented the HTTPS web allowlist and metadata TTL. |
| `backend/package.json` | Included the additional backend tests in the test command. |
| `backend/src/app.js` | Wired details routes and the production CORS allowlist. |
| `backend/src/config/channels.json` | Replaced the NASA slot and removed fixed broadcast hints. |
| `backend/src/config/channels.js` | Validated the optional pinned canonical identity. |
| `backend/src/config/env.js` | Validated production origins and bounded the search limit. |
| `backend/src/controllers/channel.controller.js` | Shared channel projection, scoped details, dashboard fallback and error states. |
| `backend/src/routes/channel.routes.js` | Added the allowlisted channel-videos route. |
| `backend/src/server.js` | Connected caches, YouTube budgets and background archive refresh. |
| `backend/src/services/channel-catalog.service.js` | Added metadata fields, canonical identity checks and failure cooldown. |
| `backend/src/services/live-status.service.js` | Removed fixed hints and accepted verified playlist candidates through normal live checks. |
| `backend/src/services/quota-store.js` | Persisted the daily general API budget alongside search accounting. |
| `backend/src/services/recent-videos.service.js` | Added cached, coalesced uploads and quota-controlled completed broadcast discovery. |
| `backend/src/services/youtube.service.js` | Mapped channel statistics and official upload and video data, and gated general API requests. |
| `backend/tests/channels-config.test.js` | Verified the intended replacement and channel order. |
| `backend/tests/live-status.test.js` | Updated restart tests to use saved verified IDs. |
| `backend/tests/support.js` | Allowed quota tests to exercise a reduced general-request cap. |
| `backend/tests/recent-videos.test.js` | Covered cache, quotas, ownership, eligibility, empty and archived results, and validation. |
| `src/app/_layout.tsx` | Registered the reusable player route. |
| `src/app/home.tsx` | Linked dashboard cards to the player. |
| `src/app/channel/[id].tsx` | Added details, refresh, selection, Back to Live, description, responsive navigation and player lifecycle. |
| `src/components/branding/ChannelAvatar.tsx` | Added a reusable official profile image and neutral fallback. |
| `src/components/home/ChannelCard.tsx` | Added the channel avatar, one LIVE badge and latest-video title fallback. |
| `src/components/home/ChannelGrid.tsx` | Passed the selected channel to navigation. |
| `src/components/player/PlaybackFrame.tsx` | Added loading, error messaging, retry and explicit YouTube fallback. |
| `src/components/player/playerDocument.ts` | Built the official IFrame document and validated player events. |
| `src/components/player/YouTubePlayer.tsx` | Added Android/iOS WebView with app identification and native fullscreen support. |
| `src/components/player/YouTubePlayer.web.tsx` | Added browser IFrame with referrer policy and source-checked events. |
| `src/constants/theme.ts` | Removed the unused loading-ring token. |
| `src/hooks/ChannelsContext.tsx` | Preserved independent live verification when catalog metadata is stale. |
| `src/services/api.ts` | Parsed extended metadata and created cancellable channel-detail requests. |
| `src/services/channelPresentation.ts` | Added recent video thumbnail fallback. |
| `src/services/playback.ts` | Centralized playback priority and duration formatting. |
| `src/types/index.ts` | Added shared details and video models and removed obsolete static config types. |
| `tests/playback.test.mjs` | Covered playback priority, recorded selection and response validation. |
| `src/config/channels.ts` | Deleted unused mobile-side channel list. |
| `src/components/BrandMark.tsx` | Deleted unused duplicate branding component. |
| `src/components/splash/LoadingRing.tsx` | Deleted the unused legacy spinner. |
| `README.md`, `backend/README.md` | Documented usage, configuration, API and quota behavior. |
| `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT_PLAN.md`, `docs/PROJECT_STATUS.md`, `docs/REQUIREMENTS.md` | Updated architecture, phase and channel references. |
| `docs/PHASE_4_AUDIT.md` | Preserved pre-change findings and risk classifications. |
| `docs/PHASE_4_REPORT.md` | Recorded implementation, verification and launch instructions. |

## Verification

- TypeScript, Expo lint, Expo dependency compatibility and Expo Doctor passed. Doctor reported 20 of 20 checks.
- All 20 frontend tests and 53 backend tests passed.
- Expo exported Android, iOS and Web successfully. The Git whitespace check passed.
- The controlled official API lookup verified Vistara identity and uploads metadata. The running local API returned all six configured channels, Vistara’s real image URL and an active embeddable broadcast. Lofi Girl returned five eligible recordings, including one completed broadcast.
- Headless Chromium rendered Vistara branding, its Kannada broadcast title, the official player and the legitimate empty state. Back and Home removed the player. A separate Chromium run rendered five real Lofi Girl recordings, switched the single iframe to a recording and restored the live embed with Back to Live. The Vistara live iframe reached buffering but did not reach the playing state within the follow-up check.
- Native signed builds, physical-device playback and fullscreen were not executed.

## Windows launch and acceptance

Run in two PowerShell windows. Keep the existing private environment files.

```powershell
Set-Location 'C:\Users\Admin\Desktop\AURORA\AuroraStream\backend'
npm.cmd ci
if (!(Test-Path '.env')) { Copy-Item '.env.example' '.env' }
notepad.exe .env
npm.cmd run dev
```

Set `YOUTUBE_API_KEY` in the backend file only. For LAN devices, set `EXPO_PUBLIC_API_BASE_URL=http://YOUR_WINDOWS_WIFI_IP:5000` in the root `.env`. Release builds must use an HTTPS API. For separately hosted web production set `WEB_ALLOWED_ORIGINS` on the backend. Keep your existing real key and local quota ledger.

```powershell
Set-Location 'C:\Users\Admin\Desktop\AURORA\AuroraStream'
npm.cmd ci
if (!(Test-Path '.env')) { Copy-Item '.env.example' '.env' }
ipconfig
notepad.exe .env
npx.cmd expo start --lan
```

- Android physical device. Scan the QR code from SDK 58-compatible Expo Go. For a configured Android emulator, run `npx.cmd expo start --android` and use the API address reachable from that emulator.
- iPhone or iPad. Scan the QR code with Camera and open SDK 58-compatible Expo Go. A Windows host cannot run Xcode’s iOS Simulator.
- Web. Run `npx.cmd expo start --web` from the root. A local development browser can reach `http://127.0.0.1:5000` if it runs on the backend host.
- Expo Go includes `react-native-webview` for supported SDK builds. Use a standalone development build to validate the production app identifier, native fullscreen, and release networking as needed. Exported JavaScript bundles are not signed native apps.

### Device checklist

- [ ] Verify Vistara’s official avatar on the dashboard and player. Check title and description in Kannada.
- [ ] Start an embeddable live broadcast. Use YouTube’s official Play control if autoplay is blocked. Try pause, fullscreen, rotation and exit fullscreen.
- [ ] Open a channel with eligible recorded videos. Select a recording, verify its highlight and metadata, and use Back to Live.
- [ ] Background the app or leave via Back or Home. Confirm audio stops and no second player remains.
- [ ] Verify retry after disconnect, disabled embedding, the empty recordings state and automatic updates after the relevant cache TTL.
