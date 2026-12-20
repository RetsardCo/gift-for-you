# 11 --- Architecture Decision Records

## ADR-001 --- Cloudflare-only

**Status:** Accepted for MVP. Use Workers, D1 and R2; no Supabase.
Reason: Workers run frontend/API, D1 stores relational records, R2
stores media. One platform reduces integration overhead. Revisit if
integrated Supabase Auth, advanced Postgres or Realtime becomes
necessary.

## ADR-002 --- D1 is primary relational database

**Status:** Accepted. Store gifts, media metadata and lifecycle. Do not
use KV as relational database.

## ADR-003 --- Private R2 media

**Status:** Accepted. User media remains in private bucket and is
delivered only after authorization and unlock checks.

## ADR-004 --- Owner secret instead of mandatory accounts

**Status:** Accepted for MVP. Generate high-entropy owner secret, return
once, store only hash. Lost secret cannot be recovered without a
verified recovery mechanism; tell users clearly.

## ADR-005 --- Server-authoritative unlock

**Status:** Accepted; security critical. Every private content/media
request checks server UTC.

## ADR-006 --- Progressive 3D

**Status:** Accepted. Build functional 2D first. 3D is lazy-loaded and
never required to read a gift.

## ADR-007 --- No commercial music catalog in MVP

**Status:** Accepted. Start with voice recording/upload and properly
licensed audio. Verify provider terms before adding catalog music.

## ADR-008 --- Secret inbox deferred

**Status:** Deferred to P2. Public anonymous contributions add spam,
harassment, moderation and storage risks.

## ADR-009 --- Retention

**Status:** Proposed. Drafts expire after 30 inactive days; published
gifts 90 days after unlock. Finalize and disclose before launch.
