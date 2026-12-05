# Aurora Stream — Project status

**Current phase:** Branded splash (requested early; Phase 2 grid still pending approval)  
**Status:** Splash implemented; waiting for approval before next work  
**Expo SDK:** 58.1.x (`expo` `~58.1.1`)  
**App version:** 1.0.0  

## Done in Phase 1

- Inspected existing Expo Router template (`src/app/`)
- Removed starter Explore tab, demo components, and demo images
- Display name **Aurora Stream**, slug **aurora-stream**
- Provisional Android package and iOS bundle ID: `com.aurorastream.app` (client confirmation required before production)
- Dark UI (`userInterfaceStyle`: `dark`)
- Theme tokens, TypeScript models, temporary channel config
- Foundation home screen only
- Docs and Cursor architecture rule

## Done — branded splash (this task)

- Native Expo splash (near-black `#02050F` plus triangular brand mark) fades into the animated React Native splash
- SVG `AuroraLogo`, sapphire-to-black background, metallic STREAM wordmark, checking-only live badge, loading ring
- Auto-navigate to `/home` via `router.replace` (1.8s, network-independent)
- Reduced-motion path; Android back cannot reopen splash

## Explicitly not done

- Backend / YouTube Data API
- Channel grid, live badges with real counts, player, offline screen
- Firebase, auth, payments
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
- Written authorization for production channels
- Store-quality icon, splash, and screenshots
