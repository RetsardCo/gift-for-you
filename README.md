# Christmas Post Office (Gift For You)

Christmas Post Office accepts a handwritten letter, optional keepsake photos, and a music box track, wraps them in an interactive 3D gift scene, and gates private content on the server until December 25 or a chosen `unlock_at` UTC timestamp. Requests before release return HTTP `423 Locked`.

Live deployment: https://christmas-post-office.retsardco.workers.dev

![Gift For You social preview](public/og-banner.png)

## How to Use

Open the live app or run it locally to create and share a sealed delivery:

1. Build a gift in the browser by writing a letter, picking a 3D keepsake or box style, optionally attaching compressed photos or audio, and setting the opening timestamp.
2. Seal the gift. The API returns a public recipient URL (`/gift/<publicId>`) and a one-time owner management URL (`/manage/<publicId>#<secret>`).
3. Send only the recipient link to the recipient. Keep the owner link private; the client reads `#<secret>`, clears it from the address bar with `history.replaceState`, and exchanges it for a short-lived signed session cookie.
4. Before `unlock_at`, recipients see the sealed 3D box and countdown. After `unlock_at`, the server serves the letter, photos, and audio.

Two seeded demo routes work out of the box in local development:

- Sealed December 25 demo: `/gift/demo-christmas-sealed`
- Ready-to-open demo: `/gift/demo-christmas-ready`

## Local Development

Requires Node.js 22+ (for built-in `node:sqlite`) and npm.

```bash
npm install
npm run dev
```

`server.ts` serves the Vite app and `/api/v1` router on `http://localhost:3000`, runs all SQL migrations in `migrations/`, and writes uploaded media to `.data/r2-objects/`.

## Verification and Testing

```bash
npm run lint     # TypeScript type checking (tsc --noEmit)
npm test         # Unit, time-lock, upload security, owner auth, and Secret Inbox tests
npm run build    # Production Vite build into dist/
```

## Architecture

A shared Hono + Zod + Web Crypto router (`server/api.ts`) runs on both Cloudflare Workers (`worker/index.ts`) and local Express (`server.ts`).

| Layer | Implementation |
| --- | --- |
| Frontend | React 19, TypeScript, Tailwind CSS v4, Vite, lazy-loaded Three.js 3D scene with 2D SVG fallback and reduced-motion mode |
| API (`/api/v1`) | Hono typed router, Zod validation, request IDs, CORS/Origin and CSRF checks, rate limiting, optional Turnstile verification, idempotency keys, optimistic version locking |
| Database (`migrations/`) | SQLite / D1 schema (`0001_initial_schema.sql`, `0002_secret_inbox.sql`, through `0006_media_blob_chunks.sql`) |
| Media storage | Optional private R2 bucket (`MEDIA_BUCKET`), chunked D1 fallback tables (`media_blobs` and `media_blob_chunks`) when R2 is unset, or `.data/r2-objects/` locally |
| Time-lock gate | `GET /api/v1/gifts/:publicId/content` and `GET /api/v1/gifts/:publicId/media/:mediaId` compare server UTC time to `unlock_at` and return `423 Locked` before release |

Upload tickets are short-lived and single-object. The server inspects magic bytes (rejecting SVG, HTML, scripts, archives, and executables) after client-side image compression and EXIF stripping, then streams media only after unlock or owner authentication.

## Cloudflare Workers Deployment

See `wrangler.toml` and `09_CLOUDFLARE_DEPLOYMENT_RUNBOOK.md` for full environment configuration.

```bash
# 1. Create a D1 database and set database_id in wrangler.toml
npx wrangler d1 create christmas-post-office

# 2. Apply SQL migrations remotely
npx wrangler d1 migrations apply christmas-post-office --remote

# 3. Set required Worker secret (never commit .dev.vars)
npx wrangler secret put OWNER_TOKEN_PEPPER
# Optional:
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put CONTENT_KEK

# 4. Build static assets and deploy
npm run build
npx wrangler deploy
```

D1 chunked BLOB storage handles media when `MEDIA_BUCKET` is not bound. If you enable R2 in the Cloudflare Dashboard, uncomment `[[r2_buckets]]` in `wrangler.toml` to route uploads to R2 automatically.

## Security and Retention

Owner secrets are 256-bit random tokens returned once on creation and stored only as HMAC-SHA256 digests keyed with `OWNER_TOKEN_PEPPER`. Sessions use `HttpOnly`, `Secure`, `SameSite=None; Partitioned` cookies over HTTPS plus CSRF and Origin verification.

Unpublished drafts expire after 30 inactive days; published deliveries and Secret Inboxes expire 90 days after unlock through the scheduled cleanup handler (`server/cleanup.ts`). Server-side time locks block early reads through the API, though they cannot stop a sender or owner-link holder from sharing the content outside the app.

## License

Released under the [MIT License](LICENSE). Original 3D/2D/audio assets are documented in [ASSET_LICENSES.md](ASSET_LICENSES.md).
