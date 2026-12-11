# Phase 4 pre-change production-readiness audit

The audit covers the existing Expo SDK 58 / React Native 0.88 project, Express API, working-tree changes, configuration, route and cache contracts, and production dependency advisory results. The tracker contains environment templates. A tracked-file scan found no matching Google API keys, GitHub tokens or private-key markers. The app exposes its API URL through Expo and the backend owns the YouTube key. The scan does not cover Git history or external credential stores. Docker, signed native builds, and store credentials were outside this audit.

## Critical

No confirmed Critical issues.

## High

| ID | Location before remediation | Finding and impact | Proposed remedy | Confidence |
| --- | --- | --- | --- | --- |
| H01 | backend/src/services/channel-catalog.service.js:38–73 | A failed cold or expired metadata lookup immediately reopens the upstream path. Repeated public requests can consume shared YouTube quota during outages. Cache writes after coalescing also repeat per waiter. | Bound upstream attempts, use failure cooldowns, write inside the coalesced work and retain stale cache. | Confirmed |
| H02 | backend/src/config/env.js:45–55 and backend/src/services/youtube.service.js:27 | The local search cap does not cap daily use of other YouTube endpoints. Polling, cold starts and future uploads can compete for the same project allocation. | Persist a shared non-search daily cap and enforce it in the YouTube client; keep the existing search cap for both search purposes. | Confirmed |
| H03 | backend/src/app.js:54 and src/config/api.ts:1 | Production web cannot use a separate public API origin because CORS disallows all cross-origin requests. Release clients already require HTTPS; native clients are unaffected by CORS. | Add an explicit HTTPS origin allowlist. Preserve same-origin and native requests. | Confirmed for split-origin production web |

## Medium

| ID | Location before remediation | Finding and impact | Proposed remedy | Confidence |
| --- | --- | --- | --- | --- |
| M01 | package-lock.json, Expo dependency tree | npm reported three related moderate production advisories involving Expo, @expo/fingerprint and minimatch. The suggested automated fix downgrades Expo to SDK 52. Backend npm audit reported zero production findings. | Keep SDK 58 compatibility and use a supported patch once available. | Confirmed |
| M02 | backend/src/config/channels.json:2–43 | Configured broadcast IDs can become stale; the NASA slot is still temporary. | Verify the requested channel via official forHandle, remove fixed video hints and recheck persisted discovered IDs. | Confirmed |
| M03 | backend/src/services/youtube.service.js:118–136 and backend/src/controllers/channel.controller.js:43–67 | Catalog lacks public statistics, uploads IDs and recorded playback metadata. The dashboard has no recent video fallback. | Extend the catalog and introduce bounded, ownership-checked upload and archive discovery. | Confirmed |
| M04 | src/hooks/ChannelsContext.tsx:96 | Metadata-cache expiration suppresses independently verified live status for the entire list. | Keep catalog freshness separate from verification freshness. | Confirmed |
| M05 | src/components/home/ChannelCard.tsx:75–108 and src/app/home.tsx:48 | A live card renders two LIVE badges and a card press has no player destination. Small cards can crop long text by design. | Keep one LIVE badge and add a labelled reusable player route with responsive controls. | Confirmed |
| M06 | src/components/splash/LoadingRing.tsx:20, src/components/BrandMark.tsx:1, src/config/channels.ts:1 | The tracked components and static mobile channel config have no current imports. The static list can diverge from the backend. | Remove verified unused code and its private theme tokens where applicable. | Confirmed |
| M07 | backend/src/services/quota-store.js:11–17 and backend/src/services/cache.service.js:1–6 | Instance-local cache and JSON accounting cannot coordinate a horizontally scaled deployment. | Operate one instance today; use durable shared state before scaling. | Potential production risk |
| M08 | app.json:13–43 | Native identifiers are provisional. Expo’s current native build configuration lacks signed-device verification and a hosted HTTPS backend. | Verify local bundles, document what still needs EAS/device and transport testing. | Potential deployment risk |
| M09 | backend/src/controllers/channel.controller.js:22–25 | An untyped cast hides catalog/live record drift in JavaScript. | Reuse the serialized channel projection for both routes and runtime-validate the frontend contract. | Confirmed |

The existing public API is read-only, validates configured channel entries, rate limits requests and returns sanitized API errors. The current dashboard has loading, empty, retry and safe-area handling. No keyboard-driven screen requires a keyboard avoidance wrapper. No source files were modified before this report.
