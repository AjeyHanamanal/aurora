# Aurora Stream API

Local Node.js API for Aurora Stream. It resolves the six configured YouTube channels through the official YouTube Data API v3, caches channel metadata, discovers active live broadcasts, and serves accurate live status to the mobile app.

This service does not store an API key in the repository and does not fabricate live statuses or viewer counts.

## Requirements

- Node.js 20 or newer (checked on Node.js 22)
- A YouTube Data API v3 key, stored only in `backend/.env`

Native `fetch` is used. No YouTube scraping library is installed.

## Install

From the repository root:

```bash
cd backend
npm install
```

## Environment

```bash
# Windows
copy .env.example .env

# macOS / Linux
cp .env.example .env
```

Then open `backend/.env` and fill in `YOUTUBE_API_KEY`. All other variables have sensible defaults and are optional during development. **Do not overwrite an existing `.env` — only add the missing lines.**

The four Phase 3B variables to add (if upgrading from Phase 3A):

```env
LIVE_DISCOVERY_INTERVAL_SECONDS=7200
LIVE_STATUS_CHECK_INTERVAL_SECONDS=60
YOUTUBE_DAILY_SEARCH_BUDGET=80
LIVE_STATUS_STALE_AFTER_SECONDS=180
```

Full variable reference:

| Variable | Default | Notes |
|---|---|---|
| `PORT` | `5000` | HTTP listen port |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `YOUTUBE_API_KEY` | _(empty)_ | Required for all YouTube-backed routes |
| `YOUTUBE_REQUEST_TIMEOUT_MS` | `10000` | Abort timeout for each YouTube call (ms) |
| `CHANNEL_METADATA_CACHE_TTL_SECONDS` | `3600` | How long channel name/thumbnail/description is cached |
| `LIVE_DISCOVERY_INTERVAL_SECONDS` | `7200` | How often the scheduler runs `search.list` per channel |
| `LIVE_STATUS_CHECK_INTERVAL_SECONDS` | `60` | How often the scheduler re-verifies a known live video ID |
| `YOUTUBE_DAILY_SEARCH_BUDGET` | `80` | Max `search.list` calls/day. Each costs 100 quota units. **Verify your project quota in Google Cloud Console.** |
| `LIVE_STATUS_STALE_AFTER_SECONDS` | `180` | Seconds before a live-status entry is flagged `isStale:true` |

`backend/.env` and `backend/.quota-state.json` are gitignored. Do not commit either.

## Start

Development (restarts when files change):

```bash
npm run dev
```

Production-style start:

```bash
npm start
```

The API listens on `http://127.0.0.1:5000` by default.

## Endpoints

### `GET /api/health`

Works without a YouTube API key. Never returns the key.

```json
{
  "name": "Aurora Stream API",
  "status": "ok",
  "timestamp": "2026-12-05T12:00:00.000Z",
  "youtubeConfigured": true
}
```

### `GET /api/channels`

Returns the six configured channels with YouTube metadata and live status.

**When YouTube is configured and the background scheduler has run:**

```json
{
  "ok": true,
  "data": {
    "channels": [
      {
        "id": "nasa",
        "youtubeChannelId": "UCNASA",
        "youtubeHandle": "@NASA",
        "name": "NASA",
        "thumbnailUrl": "https://yt3.ggpht.com/example",
        "description": "Channel description.",
        "status": "live",
        "liveVideoId": "dQw4w9WgXcQ",
        "liveTitle": "NASA Live: Artemis Launch",
        "liveDescription": "Watch the live coverage.",
        "liveThumbnailUrl": "https://i.ytimg.com/vi/example/maxresdefault.jpg",
        "concurrentViewers": 142000,
        "actualStartTime": "2026-12-05T10:00:00Z",
        "embeddable": true,
        "lastDiscoveryAt": "2026-12-05T11:00:00.000Z",
        "lastStatusCheckAt": "2026-12-05T11:01:00.000Z",
        "updatedAt": "2026-12-05T11:01:00.000Z",
        "isStale": false
      }
    ],
    "cache": {
      "fresh": true,
      "stale": false,
      "cachedAt": "2026-12-05T11:00:00.000Z",
      "expiresAt": "2026-12-05T12:00:00.000Z",
      "ttlSeconds": 3600,
      "staleReason": null
    }
  }
}
```

**Status values:**

| Value | Meaning |
|---|---|
| `"live"` | A public broadcast was found and verified by `videos.list` |
| `"offline"` | Discovery succeeded but found no active broadcasts |
| `"unknown"` | API unavailable, quota exhausted, or no check has run yet |

**Live fields when status is `"offline"` or `"unknown"`:** all null.

**`isStale`:** `true` when the last status check is older than `LIVE_STATUS_STALE_AFTER_SECONDS`. Always `true` before the first check completes.

**`embeddable`:** `false` does not change `status`. A non-embeddable broadcast is still `"live"`.

**Missing API key:**

```json
{
  "ok": false,
  "error": {
    "code": "CONFIGURATION",
    "message": "YouTube API key is not configured.",
    "retryable": false
  }
}
```

## Try it

Browser (no API key needed for health):
- http://127.0.0.1:5000/api/health
- http://127.0.0.1:5000/api/channels

Postman: `GET` those URLs. No request body or authorization header.

Automated tests (no real quota used):

```bash
npm test
```

## Background scheduler

When YouTube is configured, two background loops start automatically at process start:

**A. Discovery loop** (every `LIVE_DISCOVERY_INTERVAL_SECONDS`, default 2 h per channel)
- Calls `search.list` with `eventType=live` for each channel.
- Subject to `YOUTUBE_DAILY_SEARCH_BUDGET`. If the budget is exhausted, the channel moves to `unknown` rather than keeping a stale `live` state.
- Results are candidate video IDs, not confirmed statuses.

**B. Status-check loop** (every `LIVE_STATUS_CHECK_INTERVAL_SECONDS`, default 60 s)
- Calls `videos.list` in one batched request across all channels that have a candidate ID.
- Confirms `live`, detects ended broadcasts, and attempts replacement discovery when budget allows.
- A channel only moves to `offline` after a *successful* API call returns no active broadcast.
- API failures move channels to `unknown`, never `offline`.

**Selection strategy** when multiple candidate broadcasts are found:
1. Filter out ended broadcasts (`actualEndTime` present).
2. Prefer the first embeddable result.
3. Fall back to the first result regardless of `embeddable`.

**Quota math** (defaults):
- `search.list` = 100 units/call. 80 searches/day × 100 = 8,000 units.
- `videos.list` = 1 unit/call. 60s interval × 24 h = up to 1,440 units/day.
- Total: ~9,440 units/day against a default quota of 10,000.
- **Verify your actual project quota in Google Cloud Console** before changing `YOUTUBE_DAILY_SEARCH_BUDGET`.

**Quota reset timezone:** midnight Pacific Time (`America/Los_Angeles`), regardless of server timezone. The `.quota-state.json` file tracks the Pacific calendar date.

## Channel configuration

`src/config/channels.json` is independent of the mobile app:

| Internal id | Configured name | Handle |
|---|---|---|
| `nasa` | NASA | `@NASA` |
| `sky-news` | Sky News | `@SkyNews` |
| `al-jazeera-english` | Al Jazeera English | `@aljazeeraenglish` |
| `lofi-girl` | Lofi Girl | `@LofiGirl` |
| `dw-news` | DW News | `@dwnews` |
| `bloomberg-television` | Bloomberg | `@markets` |

These handles are development references, not a content license. Startup rejects any list that is not exactly six unique channels.

Handle lookup uses `channels.list` with `forHandle`. Live discovery uses `search.list`. Verification uses `videos.list`. `liveBroadcasts.list` is not used (requires OAuth for third-party channels).

## Security

- `helmet` security headers on every response
- CORS reflects the caller in development/test; disabled for browser cross-origin in production
- 60 requests per minute per IP on `/api`
- All YouTube calls abort at `YOUTUBE_REQUEST_TIMEOUT_MS`
- Central error handler: no stack traces or credentials in client responses
- Logs drop `key=` query strings and credential-named fields
- `.env` and `.quota-state.json` are gitignored

## Caching and persistence limitations

**Metadata cache:** in-memory, single process. TTL governed by `CHANNEL_METADATA_CACHE_TTL_SECONDS`. Lost on restart.

**Quota state:** written to `.quota-state.json` so the daily counter survives restarts. This is a single-instance development model. **A multi-instance production deployment must replace this with a shared store (Redis, database row, or equivalent)** so all instances share one counter. Otherwise each instance counts independently and quota is multiplied.

**Live state:** in-memory, single process. After a restart the scheduler re-runs discovery immediately (subject to budget and the persisted `lastDiscoveryAt` timestamps), so live state is restored within one discovery cycle.

## Not in this phase

- Mobile app connection to this API
- Playback
- Database or Firebase
- Backend deployment
