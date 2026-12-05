# Aurora Stream — Requirements

Premium dark-blue mobile application that aggregates six YouTube channels, reports live broadcast status, and plays supported live streams inside the app.

## Product scope

1. Branded splash screen with logo and loading animation (later phase).
2. Home screen with exactly six channel cards in a 2-column × 3-row grid.
3. Thumbnails, names, broadcast titles, and LIVE / Offline / Unknown indicators.
4. Manual refresh.
5. Embedded YouTube live player (WebView + IFrame Player API) for supported broadcasts.
6. Quick channel switching.
7. Offline fallback screen.
8. Graceful network and API error handling.
9. Dynamic channel configuration without a mobile rebuild (remote JSON via backend).
10. Android and iOS compatibility.
11. YouTube Data API keys stored only on the backend.
12. Production builds via Expo EAS; identifiers confirmed with the client before store registration.

## Design system

| Token | Value |
| --- | --- |
| Midnight background | `#050B1E` |
| Sapphire surface | `#0B1D45` |
| Royal blue | `#1746A2` |
| Electric cyan | `#22D3EE` |
| Primary text | `#F1F5F9` |
| Secondary text | `#94A3B8` |
| Card border | `#244675` |
| LIVE | `#EF4444` |
| Offline | `#64748B` |

Tokens live in `src/constants/theme.ts`.

## Temporary development channels

Public handles only. Canonical YouTube channel IDs are **nullable** until the backend resolves and verifies them. Live status is **not** known at this stage.

| Internal ID | Name | Handle |
| --- | --- | --- |
| `nasa` | NASA | `@NASA` |
| `sky-news` | Sky News | `@SkyNews` |
| `al-jazeera-english` | Al Jazeera English | `@aljazeeraenglish` |
| `lofi-girl` | Lofi Girl | `@LofiGirl` |
| `dw-news` | DW News | `@dwnews` |
| `bloomberg-television` | Bloomberg Television | `@markets` |

These channels may block embedding, may not be live, and are development references only. Client channels replace this list later.

## Out of scope until later phases

- Node.js/Express backend
- YouTube Data API v3
- Video playback
- Firebase
- EAS production profiles and store submission
- Authentication, payments, subscriptions
- Fabricated API keys or live status
