# 09 --- Cloudflare Deployment Runbook

Cloudflare CLI and dashboard labels can change. Verify current official
documentation before production deployment.

## Required resources

Cloudflare account; Workers project; separate D1 databases for
preview/production; private R2 buckets; Turnstile site key/secret;
optional custom domain.

## Official references

-   Workers Static Assets:
    https://developers.cloudflare.com/workers/static-assets/
-   Workers best practices:
    https://developers.cloudflare.com/workers/best-practices/
-   Workers limits:
    https://developers.cloudflare.com/workers/platform/limits/
-   D1 pricing: https://developers.cloudflare.com/d1/platform/pricing/
-   R2 pricing: https://developers.cloudflare.com/r2/pricing/
-   R2 presigned URLs:
    https://developers.cloudflare.com/r2/api/s3/presigned-urls/
-   Storage options:
    https://developers.cloudflare.com/workers/platform/storage-options/
-   Turnstile: https://developers.cloudflare.com/turnstile/

## Scaffold

``` bash
npm create cloudflare@latest -- christmas-post-office --framework=react
cd christmas-post-office
npm install
npm run dev
```

Choose the React and Workers deployment options offered by the current
wizard. Do not overwrite an existing project without inspection.

## D1

Example CLI patterns; confirm exact syntax using current Wrangler help:

``` bash
npx wrangler d1 create christmas-post-office-prod
npx wrangler d1 create christmas-post-office-preview
npx wrangler d1 migrations create christmas-post-office create_initial_schema
npx wrangler d1 migrations apply christmas-post-office-prod --remote
```

Keep preview and production isolated. Use versioned migrations.

## R2

Create private buckets for preview and production. Bind bucket privately
to Worker. Do not enable public access for private gift media. Configure
narrow CORS for exact app origins and required methods/headers. For
browser upload, use short-lived, one-object, one-method presigned PUT or
proxy through Worker.

## Secrets

Non-secret variables: `APP_ORIGIN`, `PUBLIC_BASE_URL`,
`TURNSTILE_SITE_KEY`. Worker secrets: `TURNSTILE_SECRET_KEY`,
`OWNER_TOKEN_PEPPER`, optional `CONTENT_KEK`. Example:

``` bash
npx wrangler secret put OWNER_TOKEN_PEPPER
npx wrangler secret put TURNSTILE_SECRET_KEY
```

Do not use `VITE_*` for secrets. Keep local `.dev.vars` ignored by git.

## Turnstile

Create widget, expose site key to frontend, verify token server-side
through Siteverify. A frontend widget alone is not protection.

## Deploy

``` bash
npm run build
npx wrangler deploy
```

Use generated scripts if they differ. Confirm Worker serves static
assets and `/api/*`.

## Plan limits and cost notes (checked 2026-12-19)

Official Cloudflare documentation lists Workers Free at 100,000
requests/day and 10 ms CPU per request; D1 Free at 5 million rows
read/day, 100,000 rows written/day and 5 GB total storage; R2 Standard
free allowance at 10 GB-month, 1 million Class A and 10 million Class B
operations/month, with no internet egress charge. These are usage
allowances, not a promise every workload remains free. Recheck before
launch. See official pricing links above.

## Production checklist

-   [ ] Domain/HTTPS configured.
-   [ ] Production Worker and bindings configured.
-   [ ] Production D1 and R2 isolated from preview.
-   [ ] Migrations applied.
-   [ ] Secrets configured.
-   [ ] Turnstile verified server-side.
-   [ ] CORS and rate limits configured.
-   [ ] Backup/export plan documented.
-   [ ] Cron cleanup tested.
-   [ ] Spending alerts/limits reviewed.
-   [ ] Privacy/terms published.
-   [ ] Time-lock bypass tests pass.
-   [ ] Smoke test create → share → locked → unlock → open.
