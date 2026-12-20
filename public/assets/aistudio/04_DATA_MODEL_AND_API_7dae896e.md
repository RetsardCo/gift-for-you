# 04 --- Data Model and API Contract

## Initial D1 schema

``` sql
PRAGMA foreign_keys = ON;

CREATE TABLE gifts (
  id TEXT PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  owner_secret_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','published','revoked','deleted','expired')),
  recipient_name TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  dedication TEXT,
  delivery_style TEXT NOT NULL CHECK(delivery_style IN ('envelope','parcel','gift_box')),
  theme_id TEXT NOT NULL,
  decoration_json TEXT NOT NULL DEFAULT '{}',
  letter_content TEXT NOT NULL DEFAULT '',
  unlock_at TEXT NOT NULL,
  timezone TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  expires_at TEXT
);

CREATE INDEX idx_gifts_public_id ON gifts(public_id);
CREATE INDEX idx_gifts_status_expiry ON gifts(status, expires_at);

CREATE TABLE gift_media (
  id TEXT PRIMARY KEY,
  gift_id TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL CHECK(media_type IN ('image','audio')),
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  caption TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_gift_media_gift_order ON gift_media(gift_id, display_order);

CREATE TABLE owner_audit_events (
  id TEXT PRIMARY KEY,
  gift_id TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

Use parameterized SQL and versioned migrations. `decoration_json` must
be schema-validated. `letter_content` plaintext-at-rest is acceptable
only if disclosed and access-controlled; stronger encryption is
described in the security spec.

## API prefix `/api/v1`

Recipient: - `GET /gifts/:publicId` --- safe metadata + locked/unlocked
state. - `GET /gifts/:publicId/content` --- 423 before unlock; released
content after. - `GET /gifts/:publicId/media/:mediaId` --- independently
checks status and unlock. - `POST /gifts/:publicId/open` --- optional
non-sensitive open event.

Creation: - `POST /gifts` --- create; return owner secret once. -
`PATCH /gifts/:publicId` --- owner-authenticated edit. -
`POST /gifts/:publicId/publish` --- validate and publish. -
`POST /gifts/:publicId/revoke` --- revoke recipient access. -
`DELETE /gifts/:publicId` --- delete gift and media.

Owner: - `POST /owner/session` --- exchange owner secret for short-lived
session. - `GET /owner/gifts/:publicId` --- owner view. -
`PATCH /owner/gifts/:publicId` --- edit. -
`POST /owner/gifts/:publicId/uploads` --- authorize upload. -
`POST /owner/gifts/:publicId/uploads/:uploadId/complete` --- finalize
upload.

## Locked response

``` json
{
  "state": "locked",
  "recipientName": "Alex",
  "senderName": "Sam",
  "deliveryStyle": "gift_box",
  "themeId": "classic-red",
  "unlockAt": "2026-12-25T01:00:00.000Z",
  "serverTime": "2026-12-19T12:00:00.000Z",
  "timezone": "Asia/Manila"
}
```

Never include letter, media metadata, filenames, object keys, signed
URLs or encryption keys.

## Unlocked response

``` json
{
  "state": "unlocked",
  "recipientName": "Alex",
  "senderName": "Sam",
  "dedication": "For you, with love.",
  "letter": {"body": "Your letter...", "paperStyle": "warm-cream"},
  "media": [{"id": "media-id", "type": "image", "caption": "A memory", "url": "/api/v1/gifts/public-id/media/media-id"}]
}
```

## Status codes

200 success; 201 created; 400 malformed; 401 owner auth; 403
forbidden/revoked; 404 unknown; 409 lifecycle conflict; 413 too large;
415 unsupported type; 422 validation; 423 locked; 429 rate limit; 500
generic error with request ID.

## Owner token flow

Generate 256-bit random owner secret. Store keyed hash/HMAC using Worker
secret pepper. Return once. Suggested owner URL:
`/manage/<publicId>#<ownerSecret>`. Browser reads fragment then
immediately removes it with `history.replaceState`, exchanges secret
over HTTPS for short-lived HttpOnly/Secure/SameSite session. Protect
cookie mutations against CSRF and check Origin. Never log secrets.

## Upload rules

Accept JPEG/PNG/WebP initially; audio formats only after compatibility
tests. Reject SVG, HTML, scripts, archives and executables. Generate
object keys server-side. Use short-lived single-object PUT
authorization. Verify object existence/size/type before creating D1
media row. Clean orphan uploads.

## Reliability

Use idempotency keys for create; publish/delete should be retry-safe.
Use updated timestamp/version to detect stale owner edits.
