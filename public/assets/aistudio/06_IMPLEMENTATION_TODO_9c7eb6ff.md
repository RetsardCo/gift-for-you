# 06 --- Implementation To-Do

Build phase-by-phase. Each phase has a completion gate.

## Phase 0 --- Foundation

-   [ ] Confirm final product name/domain.
-   [ ] Create Git repository and inspect current project before
    scaffolding.
-   [ ] Scaffold React + TypeScript + Vite with Cloudflare Workers
    integration.
-   [ ] Configure lint, formatting, typecheck and tests.
-   [ ] Set local/preview/production environments.
-   [ ] Add routes, design tokens, responsive layout and error boundary.
-   [ ] Deploy a first preview Worker. **Gate:** app runs locally and
    deploys to preview.

## Phase 1 --- Cloudflare backend

-   [ ] Create separate D1 databases for preview and production.
-   [ ] Create separate private R2 buckets.
-   [ ] Add versioned migrations and initial gift/media/audit schema.
-   [ ] Add Worker API router and shared validation schemas.
-   [ ] Add safe error format, request IDs and strict CORS.
-   [ ] Add Turnstile server verification.
-   [ ] Add baseline rate limiting.
-   [ ] Configure secrets; never commit `.dev.vars`.
-   [ ] Add health endpoint that reveals no secrets. **Gate:** Worker
    reads/writes a D1 test row and R2 test object.

## Phase 2 --- Creation flow

-   [ ] Landing page and create CTA.
-   [ ] Delivery style selection.
-   [ ] Recipient/sender fields.
-   [ ] Letter editor and character limit.
-   [ ] Paper/font/ink theme controls.
-   [ ] Local draft autosave.
-   [ ] Live recipient preview.
-   [ ] Date/time/timezone picker.
-   [ ] Server timezone conversion/validation.
-   [ ] Create endpoint with idempotency.
-   [ ] Owner-secret generation and hash storage.
-   [ ] Publish endpoint.
-   [ ] Success page with separate recipient and owner links. **Gate:**
    text-only gift can be created and managed via owner link.

## Phase 3 --- Time lock and recipient

-   [ ] Public metadata endpoint excludes private fields.
-   [ ] Content endpoint returns 423 before unlock.
-   [ ] Server UTC comparison.
-   [ ] Countdown synchronized to server time.
-   [ ] Locked, ready, opening, opened, invalid, revoked and expired
    states.
-   [ ] Direct API bypass tests.
-   [ ] Direct media access tests. **Gate:** changing device clock or
    calling API directly cannot unlock early.

## Phase 4 --- Photos and R2

-   [ ] Private R2 bucket binding.
-   [ ] Upload authorization for one object.
-   [ ] Short-lived upload URL.
-   [ ] Image type/size validation.
-   [ ] Client resize/compression.
-   [ ] Progress/retry UI.
-   [ ] Upload finalize endpoint and D1 media row.
-   [ ] Photo reorder/caption/remove.
-   [ ] Controlled media delivery.
-   [ ] Orphan cleanup and EXIF stripping where feasible. **Gate:**
    media is inaccessible before unlock and viewable after unlock.

## Phase 5 --- Visual identity and 3D

-   [ ] Original envelope and parcel models.
-   [ ] Open/closed states.
-   [ ] Ribbon/bow, wax seal, stamps and ornament assets.
-   [ ] Optimize GLB/textures.
-   [ ] Central editor preview and decoration controls.
-   [ ] Opening animation and Skip.
-   [ ] Reduced-motion mode.
-   [ ] WebGL failure fallback to 2D.
-   [ ] Mobile performance testing. **Gate:** create-to-open works on
    desktop and mid-range mobile.

## Phase 6 --- Audio and gifts (P1)

-   [ ] Voice recording permission flow.
-   [ ] Audio upload and duration limits.
-   [ ] Editor preview and replacement.
-   [ ] User-initiated recipient playback.
-   [ ] Accessible audio controls.
-   [ ] Optional ambience.
-   [ ] Virtual gift/coupon editor and reveal. **Gate:** audio never
    autoplays without user action.

## Phase 7 --- Owner and lifecycle

-   [ ] Owner session exchange.
-   [ ] HttpOnly session cookie and CSRF/origin protection.
-   [ ] Owner dashboard and edit.
-   [ ] Replace/remove media.
-   [ ] Revoke and delete.
-   [ ] Cron expiration and R2 cleanup.
-   [ ] Retry-safe deletion and audit events. **Gate:** owner access
    isolated; deletion removes media.

## Phase 8 --- Polish and launch

-   [ ] Share-card download and QR code.
-   [ ] Native share + clipboard fallback.
-   [ ] Loading/empty/error states.
-   [ ] Responsive and accessibility audit.
-   [ ] Privacy, terms and abuse-report process.
-   [ ] SEO/social metadata that does not leak private content.
-   [ ] Production smoke test and spending controls. **Gate:** release
    acceptance checklist passes.

## Phase 9 --- Secret inbox (P2)

-   [ ] Inbox and owner secret.
-   [ ] Contribution link.
-   [ ] Anonymous/signed message mode.
-   [ ] Limits, moderation, report/delete.
-   [ ] Optional photo/audio contributions.
-   [ ] Separate abuse/security review. **Gate:** do not enable public
    inbox until moderation and abuse controls are ready.

## Definition of done

-   [ ] Typecheck, lint, tests and build pass.
-   [ ] Loading, empty, error and success states exist.
-   [ ] Mobile and keyboard behavior checked.
-   [ ] API validates untrusted input.
-   [ ] No secrets in bundle/logs.
-   [ ] Documentation updated.
-   [ ] No mockup/placeholder described as complete.

## Agent rules

Inspect repository first; implement one phase at a time; do not silently
switch to Supabase/Firebase; do not invent credentials or claim
deployment without evidence; report changed files, commands, test
results and blockers; ask before adding paid services.
