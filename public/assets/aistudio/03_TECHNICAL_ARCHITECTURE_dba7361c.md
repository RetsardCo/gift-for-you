# 03 --- Technical Architecture

## Decision

Cloudflare-only is enough for this MVP. Supabase is not required.

  Need                                   Service
  -------------------------------------- -----------------------
  Frontend hosting                       Workers Static Assets
  API/runtime                            Cloudflare Workers
  Relational data                        D1
  Photos/audio                           R2 (private bucket)
  Bot protection                         Turnstile
  Scheduled cleanup                      Cron Triggers
  Coordinated rate limiting (optional)   Durable Objects

## Stack

React + TypeScript + Vite; Cloudflare Workers/Static Assets; D1; R2;
Wrangler; Hono or a small typed router; Zod or equivalent validation;
Three.js/React Three Fiber for optional 3D; Vitest and Playwright.

Do not add Node server, Supabase, Firebase, Redis or another database
for MVP.

## Architecture

Browser → Worker (static app + API + validation/auth/unlock enforcement)
→ D1 (gift records) and private R2 (media). Turnstile verifies bot
challenges. Cron handles expiration and orphan cleanup.

## Data responsibilities

**D1:** gift IDs, display names, unlock timestamp/timezone, lifecycle,
letter or encrypted payload, theme/decor config, media metadata/object
keys, owner-secret hash, timestamps. **R2:** photos, audio, optional
share-card images. Keep bucket private. **Worker secrets:** owner-token
pepper, optional content KEK, Turnstile secret and any signing
credentials. Never expose through `VITE_*`.

## Create flow

1.  Browser performs usability validation.
2.  Worker validates again and verifies Turnstile when required.
3.  Worker creates random public ID and owner secret.
4.  Worker stores only owner-secret hash/HMAC.
5.  Worker persists draft/published gift.
6.  Worker returns recipient and owner URLs once.
7.  Owner secret cannot be recovered from D1 if lost.

## Upload flow

1.  Owner authenticates.
2.  Worker validates gift lifecycle, media type, count and quota.
3.  Worker issues short-lived authorization for one random R2 object
    key.
4.  Browser uploads directly to R2.
5.  Browser calls finalize endpoint.
6.  Worker verifies object exists, size and type; creates media row.
7.  Cron removes orphaned uploads.

## Recipient flow

Before unlock: public endpoint returns only safe metadata and server
time. Content/media endpoints independently return 423/deny until
`now >= unlock_at`. After unlock: Worker checks again, returns letter
and safe media metadata, then streams or issues short-lived media
access.

## Time model

Store `unlock_at` as UTC ISO-8601 or epoch milliseconds. Store IANA
timezone (e.g. `Asia/Manila`) and local selection as needed. Convert on
server with timezone-aware code. Never trust browser time. Define
DST/ambiguous-time behavior.

## Caching

Hashed static assets: immutable long cache. Locked metadata: initially
no-store or very short cache to avoid stale lock state. Private
content/owner API: `private, no-store`. Media access short-lived and
authorization-aware.

## Cost/performance controls

Set upload limits and per-gift quotas; resize photos; lazy-load 3D; do
not poll every second; configure spending alerts/limits. Add Durable
Objects only if rate-limit coordination or realtime features justify
them.

## Why not Supabase?

Supabase is a valid alternative, but using it alongside Cloudflare adds
a second platform. D1 + R2 meet the MVP needs. Reconsider Supabase if
integrated Auth, advanced Postgres or Realtime becomes a real
requirement.
