# Aurora Stream

Premium dark-blue mobile app (Expo / React Native) that will aggregate six YouTube channels, show live status, and play supported live broadcasts in-app.

**Phase 1 foundation only.** This repository is not ready for App Store or Google Play submission.

## Requirements

- Node.js 22.13+ (Expo SDK 58)
- npm
- Expo Go or a development build for device/simulator

## Setup

```bash
npm install
npx expo start
```

Then press `a` (Android), `i` (iOS, macOS + Xcode), or scan the QR code with Expo Go.

## Scripts

| Command | Purpose |
| --- | --- |
| `npx expo start` | Dev server |
| `npx tsc --noEmit` | Typecheck |
| `npx expo-doctor` | Dependency/config diagnostics |
| `npm run lint` | Lint (`expo lint`; ESLint is installed on first run if missing) |

## Project layout

Routes live in `src/app/` (Expo SDK 55+ template). Shared code is under `src/` (`components`, `constants`, `config`, `hooks`, `services`, `types`, `utils`).

## Temporary channels

Development handles are listed in `src/config/channels.ts`. Canonical YouTube channel IDs are unset. Live status is not claimed.

## Identifiers (provisional)

Must be confirmed with the client before production registration:

- Android package: `com.aurorastream.app`
- iOS bundle identifier: `com.aurorastream.app`

## Documentation

- [Requirements](docs/REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Development plan](docs/DEVELOPMENT_PLAN.md)
- [Project status](docs/PROJECT_STATUS.md)

## Process

Waterfall: finish the current phase, then wait for approval. Do not start Phase 2 until approved.
