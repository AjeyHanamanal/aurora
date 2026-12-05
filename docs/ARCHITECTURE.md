# Aurora Stream — Architecture

## Current stack (Phase 1)

- Expo SDK 58 managed workflow
- React Native 0.88 / React 19
- TypeScript (strict)
- Expo Router with routes in `src/app/` (SDK 55+ default; do not add a root `app/` directory)
- Entry: `expo-router/entry` (`package.json` `main`)

## Target architecture

```
[Expo app]  -->  [HTTPS API]  -->  [YouTube Data API v3]
     |                 |
     |                 +-- cache (channel IDs, later live status, quotas)
     +-- WebView IFrame Player (playback only, no API key; not built yet)
```

- Mobile app never holds the YouTube API key.
- Channel configuration for the API lives in `backend/src/config/channels.json`, separate from the mobile list.
- The API is not wired to the app yet.

## Backend (Phase 3A)

`backend/` is its own Node.js package (ES modules, native `fetch`).

- `GET /api/health` — process health; reports whether a YouTube key is configured, never the key
- `GET /api/channels` — six channels, canonical id and snippet when YouTube returns them, `status: unknown`, `liveVideoId: null`
- In-memory metadata cache for one process. Replace it before running more than one instance.
- Live `search.list` discovery is not implemented.

## Repository layout

```
src/app/           Expo Router screens and layouts
src/components/    Reusable UI
src/constants/     Theme tokens
src/config/        Temporary local channel list (mobile; not yet loaded from the API)
src/hooks/         Shared hooks
src/services/      Mobile API clients (empty until the app is connected)
src/types/         Domain models
src/utils/         Pure helpers (empty until needed)
backend/           Express API (own package.json; not deployed)
assets/            Icons and splash artwork
docs/              Requirements, plan, status
```

## Domain models

Defined in `src/types/index.ts`:

- `ChannelConfig` — internal id, display name, handle, URL, nullable `youtubeChannelId`
- `ChannelStatus` — `live` | `offline` | `unknown`
- `LiveStreamMetadata` — nullable video id, title, start time, viewers
- `ApiResponse<T>` — success or `NetworkError`
- `NetworkError` — typed code, optional HTTP status, retryable flag

Do not invent IDs or statuses. Until the backend returns a verified result, status remains `unknown` and stream metadata remains null.

## Navigation (Phase 1 + branded splash)

Single stack, header hidden, dark theme. Launch route `src/app/index.tsx` shows the animated splash, then `router.replace` to `src/app/home.tsx`. The native splash (`expo-splash-screen`, near-black background, triangular mark) is separate and hides as the animated screen mounts. Player, grid, and offline routes are not created yet.

## Native identifiers (provisional)

| Platform | Identifier |
| --- | --- |
| Android package | `com.aurorastream.app` |
| iOS bundle ID | `com.aurorastream.app` |

**Must be confirmed with the client before production Play Console / App Store Connect registration.** Changing them after first store listing is costly.

## Native generation

No checked-in `ios/` or `android/` folders (Continuous Native Generation). Configure native behavior in `app.json` and config plugins only.

## Security

- No secrets in the mobile app, `.env` committed to git, or remote JSON that ships in the binary.
- YouTube API key: `backend/.env` only. That file is gitignored. The key is not logged and is not returned by the API.
- Embed playback uses public IFrame parameters, not Data API credentials.

## Playback constraint

YouTube IFrame embeds honor each channel’s embedding policy. Some live streams cannot play in-app. The product must handle “unsupported embed” as a first-class state, not as a crash.
