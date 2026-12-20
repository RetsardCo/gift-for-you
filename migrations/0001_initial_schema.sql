-- Migration 0001: Core Christmas Post Office schema (D1 / SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS gifts (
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
  letter_encrypted INTEGER NOT NULL DEFAULT 0,
  wrapped_dek TEXT,
  virtual_gifts_json TEXT NOT NULL DEFAULT '[]',
  unlock_at TEXT NOT NULL,
  timezone TEXT NOT NULL,
  opened_count INTEGER NOT NULL DEFAULT 0,
  first_opened_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT,
  expires_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_gifts_public_id ON gifts(public_id);
CREATE INDEX IF NOT EXISTS idx_gifts_status_expiry ON gifts(status, expires_at);

CREATE TABLE IF NOT EXISTS gift_media (
  id TEXT PRIMARY KEY,
  gift_id TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL CHECK(media_type IN ('image','audio')),
  mime_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  duration_seconds INTEGER,
  display_order INTEGER NOT NULL DEFAULT 0,
  caption TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gift_media_gift_order ON gift_media(gift_id, display_order);

CREATE TABLE IF NOT EXISTS owner_audit_events (
  id TEXT PRIMARY KEY,
  gift_id TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_owner_audit_gift ON owner_audit_events(gift_id, created_at);

CREATE TABLE IF NOT EXISTS upload_tickets (
  id TEXT PRIMARY KEY,
  gift_id TEXT NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL UNIQUE,
  media_type TEXT NOT NULL CHECK(media_type IN ('image','audio')),
  expected_mime_type TEXT NOT NULL,
  max_byte_size INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('issued','uploaded','completed','expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_upload_tickets_expiry ON upload_tickets(status, expires_at);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  gift_public_id TEXT NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS abuse_reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK(target_type IN ('gift','inbox','contribution')),
  target_public_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL
);
