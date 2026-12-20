# 05 --- Security, Privacy and Time Lock

## Security objectives

-   Recipient cannot retrieve private content before release.
-   Recipient URL cannot edit/delete.
-   Public IDs are unguessable.
-   Media is not publicly addressable.
-   Unsafe uploads are rejected.
-   Secrets are absent from logs, analytics, source control and client
    bundles.

## Server-authoritative unlock

Every private content and media request must compare server UTC time to
`unlock_at`. Do not rely on disabled buttons, client JavaScript, CSS
hiding, countdown reaching zero or route guards.

Before unlock: - Public metadata endpoint returns only non-sensitive
envelope details. - Content endpoint returns HTTP 423 Locked. - Media
endpoint denies access. - No letter, photo/audio metadata, filenames,
object keys, signed URLs or keys are returned.

After unlock: - Worker rechecks time. - Worker returns content and
controlled media access.

## Stronger encryption option

For defense-in-depth, encrypt letter/media using a random per-gift data
encryption key (DEK), then wrap DEK with a key-encryption key (KEK)
stored as a Worker secret. Store ciphertext and wrapped DEK. Worker
unwraps/serves only after unlock. Never send KEK to browser. Use vetted
Web Crypto APIs; do not invent cryptography.

A server-side lock controls access through this service. It cannot stop
the sender or someone with owner access from independently sharing the
contents.

## Owner authentication

-   Owner secret: at least 256 bits from cryptographic RNG.
-   Store only keyed hash/HMAC or appropriate password hash.
-   Exchange for short-lived HttpOnly, Secure, SameSite cookie.
-   CSRF protection and strict Origin checks.
-   Rate-limit failures.
-   No insecure recovery backdoor.
-   If secret is lost and no verified recovery exists, recovery is
    impossible; disclose this.

## Media privacy

-   Private R2 bucket.
-   No permanent public object URLs.
-   Short-lived signed access or Worker streaming after authorization.
-   Random object keys; no original filename in public responses.
-   Strip EXIF/GPS metadata where practical.
-   Validate size, type, extension and file signature.
-   Reject SVG/HTML and arbitrary files.
-   Enforce quotas server-side.

## Abuse prevention

Turnstile on creation/suspicious upload; rate limits on create, owner
auth and upload authorization; strict schema validation; safe text
rendering; upload quotas; abuse report process; strict CORS. Durable
Objects may be added for coordinated limits if needed.

## Privacy and retention

Collect only display names, gift content/media, unlock schedule and
minimal security metadata. Do not require recipient email, phone or
address.

Proposed retention: - Drafts: delete after 30 inactive days. - Published
gifts: expire 90 days after unlock. - Owner deletion: remove D1 records
and R2 objects. - Orphan uploads: remove after grace period. Explain
that active-storage deletion may not instantly erase provider
backups/operational records.

## Logging

Never log letter body, owner secret, cookies, signed URLs, encryption
keys or uploaded content. Log request ID, route, status, latency, safe
error category and rate-limit events.

## Required security tests

-   Change device clock forward: still locked.
-   Call content endpoint directly before unlock: 423.
-   Call media endpoint directly before unlock: denied.
-   Recipient URL against owner API: 401/403.
-   Cross-gift media ID: denied.
-   Expired upload URL: denied.
-   SVG/HTML/executable upload: rejected.
-   Revoke then reuse recipient URL: denied.
-   Delete then access R2 object: denied.
-   Inspect logs and client bundle: no secrets.
