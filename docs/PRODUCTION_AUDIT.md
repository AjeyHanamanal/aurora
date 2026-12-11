# PNS Media production audit — baseline

This report records the state before the production-readiness fixes. The working tree already contained prior release work. Scanning tracked content for common credential patterns found no matching API key, token or private-key marker. Local env files and the quota ledger are ignored. This was a current-tree check, not a Git-history or deployed-environment audit.

## Critical

No confirmed Critical defect in the inspected source.

## High

| ID | Location before changes | Root cause and impact | Proposed fix |
| --- | --- | --- | --- |
| H1 | backend/src/services/youtube.service.js:70–91, :387–394 | Malformed successful upstream replies are treated as empty results after JSON parsing fails. A transport or schema failure can become a false offline status or wipe recent videos. | Validate successful list responses and surface a retryable upstream error so existing stale-cache paths handle it. |
| H2 | src/app/channel/[id].tsx:44–79 | Retained detail state can keep showing a verified live stream after revalidation fails. Cancellation can also allow an old request handler to update the refresh state. | Scope request ownership to the foreground/focused session, and downgrade retained live status when verification fails. |

## Medium

| ID | Location before changes | Root cause and impact | Proposed fix |
| --- | --- | --- | --- |
| M1 | src/screens/SplashScreen.tsx:20–40 and src/components/branding/AuroraLogo.tsx:44–64; src/app/home.tsx:18–20 | Welcome logo size and responsive markup depend on viewport information during first render. Web server and browser have different viewport availability. Reused logo gradient IDs also collide when routes overlap. Browser warning was reported; the initial automated baseline reproduced the animation warning but did not reproduce the hydration warning. | Provide matching server/client initial dimensions and use stable per-instance SVG resource IDs. |
| M2 | src/screens/SplashScreen.tsx:60–61, :174, :186 | The native driver is always requested, including on React Native Web. Chromium reproduced the reported warning. | Use the JS driver on web and native driver on iOS/Android for opacity and transforms. |
| M3 | src/components/player/YouTubePlayer.web.tsx:7–18 | The iframe has a render-time window branch and can be inserted before its message listener is installed. This can diverge during hydration or miss an early event. | Resolve origin after mount and register the listener before loading the document. |
| M4 | backend/src/middleware/error.middleware.js:10–28 | Express parser failures are not AppError instances and become generic 500 responses. | Return sanitized 400/413 for parser errors and delegate after headers are sent. |
| M5 | backend/src/services/quota-store.js:170–190 | Quota persistence overwrites the active JSON file. An interrupted write can corrupt the ledger and reset counters on next launch. | Use an atomic same-directory replacement and log unexpected read failures. Retain single-instance ownership. |
| M6 | package-lock.json, Expo fingerprint dependency chain | npm audit reported three related moderate production entries, involving Expo, @expo/fingerprint and minimatch. The recommended npm fix downgrades Expo to SDK 52. | Track a supported Expo patch; avoid changing SDK major for this audit. |
| M7 | backend/src/app.js:20–38 | Express uses direct peer IP for its rate limiter. Behind a shared tunnel address the default can throttle all clients together. | Document the deployment dependency; use a trusted proxy configuration only after verifying the production topology. |

## Low

| ID | Location before changes | Root cause and impact | Proposed fix |
| --- | --- | --- | --- |
| L1 | src/hooks/useReducedMotion.ts:12 | The accessibility probe may reject without a handler. | Fall back to the system event subscription and the existing default. |
| L2 | src/app/_layout.tsx:13 and src/screens/SplashScreen.tsx:68–72 | The native startup-splash calls are also invoked on web. The startup prevention call has no rejection handler. | Run native splash calls on native only and handle a rejected startup call. |
| L3 | node_modules/expo/build/async-require/fetchThenEvalJs.js:20 | Stack frame belongs to Expo’s async bundle evaluator. The frame alone does not identify an application error. No independent bundle-evaluation failure was observed in the baseline welcome check. | Fix application-owned warnings and verify direct loads and route navigation in Chromium. |
| L4 | Backend cache and local quota ledger; app.json | State is process-local and no signed Android/iOS builds or store validations are available in this environment. | Keep a single instance until shared persistence is implemented, and validate signing, policies and physical-device playback before deployment. |
