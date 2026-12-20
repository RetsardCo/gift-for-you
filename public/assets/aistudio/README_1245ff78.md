# Christmas Post Office --- Documentation Package

**Concept:** A Christmas Post Office + Interactive Gift Room. A sender
prepares a private digital letter/gift, wraps it in an interactive
envelope or parcel, and shares a link that opens on December 25 or
another chosen date.

## Product decisions

-   Cloudflare-only is sufficient for the MVP. Use Workers + Workers
    Static Assets + D1 + R2. Supabase is not required.
-   D1 is the relational database; R2 stores private photos/audio.
    Workers run the API and enforce permissions/time lock.
-   The backend---not the browser---decides when content unlocks.
-   Recipient and owner links are separate. The owner secret is shown
    once and must be saved privately.
-   Build the reliable 2D flow first; add 3D as progressive enhancement.
-   No mandatory account for MVP.

## Documentation

-   `01_PRODUCT_REQUIREMENTS.md` --- product vision, users, scope and
    requirements
-   `02_UX_AND_INTERACTION_SPEC.md` --- pages, panels, controls and
    behavior
-   `03_TECHNICAL_ARCHITECTURE.md` --- Cloudflare architecture and data
    flows
-   `04_DATA_MODEL_AND_API.md` --- D1 schema and API contracts
-   `05_SECURITY_PRIVACY_AND_TIME_LOCK.md` --- security and release
    rules
-   `06_IMPLEMENTATION_TODO.md` --- phased build checklist
-   `07_QA_AND_ACCEPTANCE_TESTS.md` --- test plan and release gates
-   `08_GOOGLE_AI_STUDIO_BUILD_BRIEF.md` --- master prompt for the
    coding agent
-   `09_CLOUDFLARE_DEPLOYMENT_RUNBOOK.md` --- setup and deployment
-   `10_ASSET_AND_CONTENT_GUIDE.md` --- visual, 3D and audio guide
-   `11_ARCHITECTURE_DECISIONS.md` --- decisions and trade-offs

## Product experience

Sender: choose envelope/parcel/gift box → personalize names → write
letter → add photos/audio → decorate → set unlock date/time → preview →
publish → share recipient link and privately save owner link.

Recipient: open link → see sealed delivery and countdown → receive no
private content before unlock → tap to open after release → watch
skippable animation → read letter and explore media.

## MVP

Landing page, guided creator, letter editor, themes, photo upload, time
lock, private recipient link, owner management, recipient opening flow,
D1/R2 backend, mobile and 2D fallback.

## Deferred

Secret inbox, anonymous contributions, group gifts, recipient replies,
user accounts, commercial music catalog, payments.

## Important limitation

The time lock prevents recipients from retrieving content through the
application before release. It cannot stop the sender or someone with
the owner secret from sharing content independently.
