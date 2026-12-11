# PNS Media — Requirements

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

## Permanent channels

The backend verifies the permanent channel handles against the canonical identities below. Live status is checked separately and can change during the day.

| App channel ID | Official name | Verified handle | Canonical channel ID |
| --- | --- | --- | --- |
| `vistara-news-live` | Vistara News Live | `@vistaranewzlive` | `UCcko36LSLlEQRvncSela3NA` |
| `pns-raj-news-kannada` | PNS Raj News Kannada 24x7 | `@pnsrajnewskannada24x7` | `UCmzQXTjsQIYiwQ1_4UQlgeg` |
| `guarantee-news` | Guarantee News | `@guaranteenews` | `UC8_bom1ERrqG-QdEsK98WkA` |
| `sampoorna-news` | Sampoorna News | `@sampoornanewschannel` | `UC_fA0zorI0nG9vHHmv4-0ww` |
| `siri-kannada` | Siri Kannada - ಸಿರಿ ಕನ್ನಡ | `@sirikannada` | `UCbrpeOoXQ5_MEJVNF5xwY3A` |
| `raj-musix-kannada` | Raj Musix Kannada | `@rajmusixkannada` | `UC8Wv45FlYxyseYTTSjMfrBQ` |

Channels may go offline or disable embedding. The player falls back to an eligible recording from the same channel when available.

## Out of scope until later phases

- Node.js/Express backend
- YouTube Data API v3
- Video playback
- Firebase
- EAS production profiles and store submission
- Authentication, payments, subscriptions
- Fabricated API keys or live status
