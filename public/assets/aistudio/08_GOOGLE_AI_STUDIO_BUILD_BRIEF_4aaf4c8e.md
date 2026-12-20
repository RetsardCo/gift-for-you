# 08 --- Master Build Brief for Google AI Studio / Neon

## Role

Act as lead product engineer for **Christmas Post Office**, a serverless
digital Christmas letter and interactive gift experience. It combines: -
Christmas Post Office: envelopes, stamps, postmarks, stationery, wax
seals and delivery labels. - Interactive Gift Room: original 3D parcel,
ribbons, ornaments and tactile opening/reveal.

Create an original product identity. Do not copy Boxsan's exact artwork,
models, wording, layout or branded assets.

## Source of truth

Read every Markdown file in this documentation package before
implementation. Security/time-lock rules take priority, then
architecture/API, then PRD/UX, then TODO sequencing. Do not silently
change stack or scope.

## Required stack

React + TypeScript + Vite; Cloudflare Workers + Workers Static Assets;
D1; private R2; Turnstile; Wrangler; optional Three.js/React Three
Fiber. CSS-first animation; add GSAP only if justified. Cloudflare-only
is intended. Supabase is not required.

## Non-negotiable security

-   Worker is authority for unlock state.
-   Every content/media route checks server UTC.
-   Never return private content/media before unlock.
-   Never trust browser clock.
-   Recipient ID is not owner credential.
-   Owner secret is high entropy and stored only as hash/HMAC.
-   R2 bucket private; no permanent public media URLs.
-   No secrets in client bundle, source, logs or analytics.
-   Validate all input server-side.
-   Reject SVG/HTML/executable uploads in MVP.
-   Render user text safely.
-   Never claim security/deployment without test evidence.

## UX

Sender: choose delivery style → names → letter → photos → optional audio
→ decorate → unlock schedule → preview → publish → receive separate
recipient and owner links. Recipient: sealed package/countdown → no
private API data before unlock → tap to open after release → skippable
animation → letter/media.

## Design

Premium, warm, original Christmas look. Central envelope/gift is focus.
Clear editor panels and persistent preview. Mobile-first. Readable
typography. Subtle texture, lighting and animation. Avoid generic
dashboard look, excessive gradients, random glassmorphism and
unnecessary motion. Provide WebGL and reduced-motion fallback.

## Working method

1.  Inspect repository and git state.
2.  Report current state and intended first changes.
3.  Implement one phase at a time.
4.  Run typecheck, lint, tests and build.
5.  Fix regressions before moving on.
6.  Update TODO and docs.
7.  Report changed files, commands, actual results, limitations and
    blockers.
8.  Do not introduce paid services or external providers without
    approval.

## First task

Do not begin with elaborate 3D. Inspect the repository, read docs,
create a plan, scaffold if needed, implement Phase 0 and Phase 1 only,
prove local D1/R2 bindings work, run checks and report evidence. Wait
for approval before the next major phase unless explicitly told to
continue.

## Required phase report

-   Phase completed
-   Files created/modified
-   Features implemented
-   Commands executed
-   Test/build results
-   Cloudflare resources created
-   Security checks performed
-   Known limitations and remaining TODOs
-   Any paid service or external dependency introduced

Never describe a placeholder or mockup as complete.
