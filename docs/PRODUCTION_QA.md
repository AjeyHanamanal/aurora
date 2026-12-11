# PNS Media quality assurance and release readiness

The [baseline audit](PRODUCTION_AUDIT.md) lists the findings, severity, source locations, root causes and proposed remedies. No confirmed Critical source defect or matching credential pattern was found. H1 and H2 were addressed. Remaining Medium risks are the Expo dependency advisories and deployment-specific proxy/rate-limit behavior. [Expo Router web rendering](https://docs.expo.dev/router/web/server-rendering/) · [React server snapshots](https://react.dev/reference/react/useSyncExternalStore)

## Fixed findings and files

| Finding | File | Change and verification |
| --- | --- | --- |
| M1 | src/hooks/useClientReady.ts | Added a stable shared hydration snapshot for server and first browser render. |
| M1 | src/hooks/useResponsiveWindow.ts | Provides matching initial viewport values, then live window dimensions. |
| M1, M2, L2 | src/screens/SplashScreen.tsx | Uses stable initial dimensions and insets. Intro and pulse use the JS driver on web and native driver on mobile. Native splash dismissal is platform-gated. Chromium verified the responsive wordmark and captured no animation warning. |
| M1 | src/components/branding/AuroraLogo.tsx | Uses per-instance React IDs for SVG paint servers. Artwork and color values are preserved. |
| M1 | src/components/splash/BrandWordmark.tsx | Reuses the shared hydration snapshot while keeping fixed SVG outlines. |
| M1 | src/app/home.tsx | Uses stable first-render dimensions for the responsive header. |
| L2 | src/app/_layout.tsx | Restricts native splash prevention/configuration to native and handles a rejected prevention call. |
| L1 | src/hooks/useReducedMotion.ts | Handles rejection from the OS preference probe while retaining the event subscription. |
| M3 | src/components/player/YouTubePlayer.web.tsx | Defers browser-only iframe work until hydration and registers the verified message listener before loading the player document. Chromium verified single-frame video switching and disposal. |
| H2 | src/app/channel/[id].tsx | Coalesces detail requests in the focused foreground session and ignores obsolete completion handlers. |
| H2 | src/services/playback.ts | Invalidates retained live status after failed detail revalidation unless an independently verified dashboard snapshot is available. |
| H2 | src/services/api.ts | Rejects detail responses that belong to a different channel. |
| H2 | tests/playback.test.mjs | Added regression coverage for failed revalidation and fallback to a recording. |
| H1 | backend/src/services/youtube.service.js | Validates successful list envelopes and surfaces a retryable 502 for malformed results. Preserves timeouts during body reads and recognizes 429. |
| M4 | backend/src/middleware/error.middleware.js | Handles invalid and oversized JSON as sanitized HTTP 400 and 413. Delegates errors after headers have been sent. |
| M5 | backend/src/services/quota-store.js | Writes the ledger via same-directory rename and blocks requests if existing quota accounting cannot be read. |
| M5 | backend/.gitignore | Ignores the transient quota ledger file. |
| H1, M4 | backend/tests/recent-videos.test.js | Added regressions for malformed upstream payloads and parser errors. |
| Report | docs/PRODUCTION_AUDIT.md | Pre-remediation findings. |
| Report | docs/PRODUCTION_QA.md | Changes, checks, limitations and acceptance steps. |

No source file was removed, dependency changed, deployment performed, commit made or push sent by this pass.

## Test results

| Check | Command or method | Result |
| --- | --- | --- |
| TypeScript | `npx.cmd --no-install tsc --noEmit` | Passed |
| Expo lint | `npm.cmd run lint` | Passed |
| Frontend suite | `npm.cmd test` | 21 passed |
| Backend suite | `npm.cmd --prefix backend test` | 55 passed |
| Expo dependency check | `npx.cmd expo install --check` | Passed |
| Expo Doctor | `npx.cmd --yes expo-doctor` | Passed 20/20 on retry. The first schema request hit a TLS connection failure. |
| Dependency audit | `npm.cmd audit --omit=dev --json` from each package | Frontend 3 moderate entries, backend zero production findings |
| Expo bundle export | `npx.cmd expo export --platform all` | Passed for Android, iOS and web |
| Credential scan | Pattern scan of tracked content and exported JS/Hermes bundles | Zero matching credential patterns |
| API smoke test | Local health, dashboard, six detail routes and retired/invalid slugs | Passed |
| Chromium regression | Headless browser against the live local API with controlled failures | Passed. No application console warnings or exceptions in the tested flows. |
| Browser media playing state | Official Vistara live and Sampoorna recorded embeds in headless Chromium | Not confirmed. Live remained unstarted; recording remained buffering. |
| Physical devices / signed builds | Android, iOS and EAS | Not run |
| Public tunnel | Expo Tunnel and Cloudflare Tunnel | Not run |


## Real API snapshot

All six responses included the configured canonical ID and official avatar URL. Retired or unknown slugs returned HTTP 404. Live streams had thumbnails. Viewer counts are displayed only when YouTube supplies them. Raj Musix Kannada had no description in the response.

| Channel | Canonical ID | Verified status | Eligible recordings |
| --- | --- | --- | ---: |
| Vistara News Live | UCcko36LSLlEQRvncSela3NA | Live, embeddable | 0 |
| PNS Raj News Kannada 24x7 | UCmzQXTjsQIYiwQ1_4UQlgeg | Live, embeddable | 5 |
| Guarantee News | UC8_bom1ERrqG-QdEsK98WkA | Live, embeddable | 5 |
| Sampoorna News | UC_fA0zorI0nG9vHHmv4-0ww | Offline | 5 |
| Siri Kannada - ಸಿರಿ ಕನ್ನಡ | UCbrpeOoXQ5_MEJVNF5xwY3A | Offline | 5 |
| Raj Musix Kannada | UC8Wv45FlYxyseYTTSjMfrBQ | Offline | 5 |

## Browser and network scope

The baseline Chromium welcome run reproduced the native-driver warning. On the fixed build Chromium covered a direct welcome load, welcome-to-dashboard navigation, six real player routes, recorded-video selection, the single iframe invariant, a simulated YouTube 150 restriction, retry, Home and Back disposal, and four additional viewport sizes. A blocked backend request showed the retry UI, then reloading via Retry restored the grid. The application console contained no hydration mismatch, SVG rendering error, standalone Expo module-evaluation error, uncaught exception or native-driver warning during those flows. The previously reported stack frame is part of Expo's async bundle evaluator and did not reproduce as a separate fault.

Chromium reported opaque-response blocking for some YouTube avatar CDN requests. A direct probe of the Vistara URL returned HTTP 200 and image/jpeg. The existing avatar fallback is available when images fail; CDN delivery across clients needs further validation. In a separate headless Chromium media probe, Vistara remained unstarted and the Sampoorna recording remained buffering. Neither reached the playing state. Physical-device media playback remains open.

The unit suites cover timeouts, malformed replies, quota and deduplication, stale metadata, status selection, eligible videos and empty playlists. Dedicated hardware/tunnel tests are still needed for real internet loss during playback, slow cellular traffic, tunnel disconnect, native pull-to-refresh, app background/resume audio, gestures, fullscreen and orientation. Low-memory/rapid lifecycle stress and app store compliance were not certified.

## Readiness assessment

| Area | Assessment |
| --- | --- |
| Frontend stability | Tested web flows and regression suites are clean. Native runtime acceptance remains. |
| Backend stability | Six channels and allowlist verified with the running API. Use one instance for the existing process-local cache and quota ledger. Restore a known-good ledger if storage becomes unreadable; the service blocks new upstream calls to protect quota. |
| Security | No matching credential pattern in inspected tracked files. Expo dependency chain has three moderate advisory entries. Backend production dependency audit reported zero. Configure trusted reverse proxy/rate limits only after validating the actual deployment topology; keep API transport HTTPS in release. |
| Video playback | Navigation, embed initialization, switching, retry and disposal can be demonstrated. Native decoding, audio behavior and fullscreen need device acceptance. |
| Network resilience | Mocked API faults and browser backend disconnect/retry verified. Cellular and tunnel fault injection remain. |
| Cross-platform | Responsive web checked. Android and iOS bundles do not establish native runtime or signed-build compatibility. |
| Client demo | Dashboard and player navigation are good for a controlled local demonstration; validate live playback and image delivery on the exact demo devices. |
| Google Play Store | Pending signed Android build, device acceptance, privacy policy and data-safety/compliance review. |
| Apple App Store | Pending signed iOS build, device acceptance, privacy disclosure and review requirements. |

## Restart and validate on Windows

Stop prior processes with Ctrl+C, then use two PowerShell windows.

```powershell
Set-Location 'C:\Users\Admin\Desktop\AURORA\AuroraStream\backend'
npm.cmd run dev
```

```powershell
Set-Location 'C:\Users\Admin\Desktop\AURORA\AuroraStream'
npx.cmd expo start --lan --clear
```

Keep the YouTube key in backend/.env. For LAN tests the root EXPO_PUBLIC_API_BASE_URL must be reachable from the phone. For an already running HTTPS backend tunnel, update the root variable to the current tunnel URL and use `npx.cmd expo start --tunnel --clear`. Tunnel connectivity was not tested in this audit.

### Android and iOS acceptance checklist

- [ ] Launch, rotate and resize where supported. Verify welcome branding, safe areas and all six dashboard cards in order.
- [ ] Play a verified live broadcast and a recording. Switch videos and use Back to Live. Exercise play/pause and fullscreen or rotate the device where supported.
- [ ] Background, resume, tap Back and Home, and reopen a different channel. Confirm the previous audio stops and only one player remains.
- [ ] On Android test hardware Back; on iOS test the back gesture. Verify exit from fullscreen returns to the active player.
- [ ] Disable network while playing and while refreshing the grid. Restore connectivity and retry, then verify statuses and fallback images.
- [ ] Test a restricted broadcast or unplayable video, the external YouTube action, and a channel with no eligible recent recordings.
- [ ] Repeat using the target signed build against the deployment HTTPS API before public release.
