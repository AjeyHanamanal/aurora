# Aurora Stream — Project status

**Current phase:** Phase 3B — live stream detection  
**Status:** Live discovery implemented locally; waiting for approval before next phase  
**Expo SDK:** 58.1.x (`expo` `~58.1.1`)  
**App version:** 1.0.0  
**API:** `backend/` (not deployed, not connected to the mobile app)  

## Done in Phase 1

- Inspected existing Expo Router template (`src/app/`)
- Removed starter Explore tab, demo components, and demo images
- Display name **Aurora Stream**, slug **aurora-stream**
- Provisional Android package and iOS bundle ID: `com.aurorastream.app` (client confirmation required before production)
- Dark UI (`userInterfaceStyle`: `dark`)
- Theme tokens, TypeScript models, temporary channel config
- Foundation home screen only
- Docs and Cursor architecture rule

## Done — branded splash

- Native Expo splash (near-black `#02050F` plus triangular brand mark) fades into the animated React Native splash
- SVG `AuroraLogo`, sapphire-to-black background, metallic STREAM wordmark, checking-only live badge, loading ring
- Auto-navigate to `/home` via `router.replace` (1.8s, network-independent)
- Reduced-motion path; Android back cannot reopen splash

## Done — Phase 3A backend

- Separate Express API in `backend/` using the official YouTube Data API v3
- `GET /api/health` and `GET /api/channels`
- Handle resolution via `channels.list` `forHandle`, then batched id metadata
- In-memory metadata cache, stale fallback, and mocked tests
- Mobile splash and home screens were not modified

## Done — Phase 3B live stream detection

- `search.list` broadcast discovery: fires per channel on a configurable interval (default 2 h), subject to a configurable daily search budget (default 80 searches/day)
- `videos.list` broadcast verification: batched across all channels on a configurable interval (default 60 s)
- Three-state status: `live` (verified), `offline` (confirmed no broadcast), `unknown` (API failure / quota / no check yet)
- Embeddable-first broadcast selection when multiple candidates are returned
- Replacement discovery when a known broadcast ends
- Persistent daily quota counter in `.quota-state.json` (survives restarts; gitignored)
- Quota resets at midnight Pacific Time (`America/Los_Angeles`) matching the YouTube API quota window
- Four new env vars: `LIVE_DISCOVERY_INTERVAL_SECONDS`, `LIVE_STATUS_CHECK_INTERVAL_SECONDS`, `YOUTUBE_DAILY_SEARCH_BUDGET`, `LIVE_STATUS_STALE_AFTER_SECONDS`
- Extended `GET /api/channels` response with: `status`, `liveVideoId`, `liveTitle`, `liveDescription`, `liveThumbnailUrl`, `concurrentViewers`, `actualStartTime`, `embeddable`, `lastDiscoveryAt`, `lastStatusCheckAt`, `isStale`
- Full backward compatibility with Phase 3A response shape
- 44 automated tests pass (27 existing + 17 new); zero real quota consumed
- Mobile splash and home screens were not modified

## Explicitly not done

- Connecting the Expo app to this API
- Backend deployment
- Live stream player (WebView / IFrame)
- Database, Firebase, auth
- EAS production config and store submission

## Identifiers (provisional)

Confirm with the client before Play Console or App Store Connect registration:

- Android: `com.aurorastream.app`
- iOS: `com.aurorastream.app`

## Production deployment dependencies (later)

- Client-confirmed bundle/package IDs
- Expo account + EAS project
- Apple Developer and Google Play accounts
- Privacy policy URL
- Backend host, YouTube API key, and quota plan
- **Shared quota store** (Redis or database) before multi-instance deployment
- Written authorization for production channels
- Store-quality icon, splash, and screenshots
