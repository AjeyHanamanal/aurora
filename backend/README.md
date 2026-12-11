# PNS Media backend

Local Node.js API for PNS Media. It resolves the six configured YouTube channels through the official YouTube Data API v3, caches channel metadata, discovers active live broadcasts, and serves accurate live status to the mobile app.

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

Abbreviated example with an offline channel after the scheduler has run.

```json
{
  "ok": true,
  "data": {
    "channels": [
      {
        "id": "sampoorna-news",
        "youtubeChannelId": "UC_fA0zorI0nG9vHHmv4-0ww",
        "youtubeHandle": "@sampoornanewschannel",
        "name": "Sampoorna News",
        "status": "offline",
        "liveVideoId": null,
        "concurrentViewers": null,
        "embeddable": null,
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

**`isStale`:** Unknown status is stale. Live status expires after `LIVE_STATUS_STALE_AFTER_SECONDS`. Confirmed offline status remains fresh through its discovery interval and a grace period equal to the greater of the live stale window and the scheduler tick interval.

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

## Broadcast recovery

The backend saves verified video IDs alongside its quota state and rechecks ownership and active status after restart. Recent uploads can supply additional active candidates through the official API. Upcoming broadcasts are excluded. Once quota permits, normal live discovery finds streams absent from the playlist.

## Channel details

`GET /api/channels/:channelId/videos` accepts configured channel slugs only. The response uses `{ ok: true, data: { channel, cache, videos, updatedAt, stale } }`. It may also return `unavailable` or `quotaExhausted` when a fresh list could not be loaded. `channel` includes canonical identity, profile image, description, optional subscriber count, uploads playlist ID and independently verified live fields. `videos` includes up to five deduplicated public embeddable uploads and completed broadcasts, with title, image, date and optional ISO duration. Unknown slugs return HTTP 404 before any upstream lookup.

Channel metadata defaults to 24 hours. Existing deployments may still set a shorter TTL in their private backend `.env`. Uploads refresh every five minutes using one playlist request and up to one batched videos request per channel. The scheduler can look for completed broadcasts when the playlist yields fewer than five. Archive discovery attempts are limited to once per channel per 24 hours, reuse the same daily search cap, and preserve 12 remaining slots for live discovery. Failures use stale uploads where available and pause repeated cache misses for 60 seconds.

One continuously running instance at the defaults can make up to 3,456 general requests per 24 hours for uploads, 1,440 for live verification, 7 for catalog initialization, and up to 80 follow-up video lookups tied to searches, about 4,983 general units in total. The six archive searches are included in the shared cap of 80 live and archive search calls. Manual refresh uses the same caches and adds no separate allowance. Failures, restarts, configuration and longer Pacific quota days can change the estimate. The persistent backend guard caps general requests at 9,500 and limits searches separately. Verify actual allocation in Google Cloud before changing the search cap. [YouTube quota calculator](https://developers.google.com/youtube/data/determine_quota_cost)

Set `WEB_ALLOWED_ORIGINS` to comma-separated HTTPS origins for separately hosted production web clients. Same-origin and native requests do not require this setting.

## Background scheduler

When YouTube is configured, the scheduler runs at startup and every `LIVE_STATUS_CHECK_INTERVAL_SECONDS` (60 seconds by default).

- The scheduler uses one batched `videos.list` request to verify known broadcasts and keeps candidate IDs for retry after a transient verification failure.
- Discovery uses `search.list` for channels without a known broadcast. A confirmed offline channel waits for `LIVE_DISCOVERY_INTERVAL_SECONDS` before another search. Failed discovery backs off before retrying.
- Searches are limited by `YOUTUBE_DAILY_SEARCH_BUDGET`. If the cap is reached, new broadcasts may remain unverified until the Pacific-time quota reset. Known broadcasts can still be checked using `videos.list`.
- A channel moves to `offline` only when a successful check finds no active broadcast.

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

| App channel ID | Official name | Verified handle | Canonical channel ID |
| --- | --- | --- | --- |
| `vistara-news-live` | Vistara News Live | `@vistaranewzlive` | `UCcko36LSLlEQRvncSela3NA` |
| `pns-raj-news-kannada` | PNS Raj News Kannada 24x7 | `@pnsrajnewskannada24x7` | `UCmzQXTjsQIYiwQ1_4UQlgeg` |
| `guarantee-news` | Guarantee News | `@guaranteenews` | `UC8_bom1ERrqG-QdEsK98WkA` |
| `sampoorna-news` | Sampoorna News | `@sampoornanewschannel` | `UC_fA0zorI0nG9vHHmv4-0ww` |
| `siri-kannada` | Siri Kannada - ಸಿರಿ ಕನ್ನಡ | `@sirikannada` | `UCbrpeOoXQ5_MEJVNF5xwY3A` |
| `raj-musix-kannada` | Raj Musix Kannada | `@rajmusixkannada` | `UC8Wv45FlYxyseYTTSjMfrBQ` |

Startup requires exactly six unique channels. Each configured identity is checked against the canonical result from YouTube.

Handle lookup uses `channels.list` with `forHandle`. On startup, the backend checks uploads for active broadcasts before considering quota-controlled `search.list`. Live verification uses `videos.list`.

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

**Live state:** in-memory, single process. After restart, discovery for unknown channels can run immediately if budget permits. The scheduler retries failed searches after a cooldown, checks known video IDs in batches, and keeps the persisted daily search cap.

## Not in this phase

- Mobile app connection to this API
- Playback
- Database or Firebase
- Backend deployment
