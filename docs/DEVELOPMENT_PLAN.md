# PNS Media — Seven-day waterfall plan

Deadline: seven days for development, testing, and production-build **preparation**. Store approval is not guaranteed inside this window.

Complete one phase. Wait for approval before the next.

## Day 1 — Phase 1: Foundation

The foundation and branded splash are in place.

- Inspect Expo SDK 58 project
- Clean starter UI
- App identity, theme, types, temporary channel config
- Minimal home screen
- Documentation and Cursor rules
- Typecheck / doctor / lint

**Not in this phase:** backend, YouTube API, player, EAS production, Firebase, auth.

## Day 2 — Phase 2: Home grid UI (no live data)

- Six cards, 2×3 grid, theme tokens
- Unknown status only (no fabricated live/offline)
- Manual refresh control (UI only)
- Placeholder thumbnails until verified assets exist

## Day 3 — Phase 3: Backend and mobile integration

- Phase 3A added the Express service, YouTube channel metadata and caching.
- Phase 3B added quota-aware live discovery and verification.
- Phase 3C integrates the splash and home grid with the API, including LAN development, active-only polling, retries and stale status handling.

- Phase 3D adds adaptive portrait and landscape layouts, a tap-to-continue welcome, and Home and Back controls using the existing stack. The Android and iOS device checks remain part of acceptance.

## Day 4 — Phase 4A: Player and embedding

- Phase 4 is implemented after approval in the current brief.
- Use one player route and the official YouTube IFrame Player API for all six channels.
- Handle embedding permission, unavailable video and channel switching.

## Day 5 — Phase 5: Resilience

- Remote channel JSON
- Offline screen
- Network/API error states
- Splash branding (logo + loading), not store submission

## Day 6 — Phase 6: Test and harden

- Android and iOS device/simulator passes
- Quota, empty, error, and embed-blocked cases
- Accessibility and performance pass on the grid/player

## Day 7 — Phase 7: Production build preparation

- Confirm package/bundle IDs with the client
- EAS project, credentials, icons, privacy copy
- Preview/production builds
- Store listing drafts — **not** a claim of approval

## Backend operation and deployment

- Hosted Node.js + Express (or equivalent) over HTTPS
- The API provides GET /api/health for diagnostics and GET /api/channels for the mobile catalog.
- Cache live lookups (tens of seconds to minutes) to protect quota
- Map handles → verified UC channel IDs once, then reuse

## YouTube API quota risks

- Default Data API quota is 10,000 units/day.
- `search.list` for live videos is expensive (100 units per call). Six channels, frequent polling, and many users will exhaust quota quickly if done from the client or without cache.
- Design: one backend poller, cached responses, conservative intervals, `unknown` on quota errors (never fake `live`).

## Content authorization

- Embedding and in-app playback require each rights holder to allow YouTube embedding.
- News and 24/7 streams often restrict embedding or change policy without notice.
- Client must confirm they have the right to present the six production channels.
- Temporary handles in this repo are **not** a license.

## App Store / Play minimum-functionality risks

Apple and Google reject thin web wrappers and apps whose primary value is opening YouTube. Mitigations to plan (later phases, not claims of compliance):

- Native navigation, offline/error states, and aggregated status that is not a single WebView of youtube.com
- Clear privacy policy, data-use disclosures
- Accurate metadata: do not claim “live” unless verified
- YouTube ToS: no API key in the app; respect playback and branding rules
- Store-build preparation follows playback and device validation.
