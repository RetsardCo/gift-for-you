-- Migration 0002: Secret Christmas Inbox (Phase 9 / P2)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS inboxes (
  id TEXT PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  owner_secret_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  prompt_message TEXT NOT NULL DEFAULT 'Leave a Christmas note, memory, or little wish for me to open.',
  theme_id TEXT NOT NULL DEFAULT 'classic-red',
  allow_anonymous INTEGER NOT NULL DEFAULT 1,
  accepting_contributions INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK(status IN ('active','closed','deleted','expired')) DEFAULT 'active',
  unlock_at TEXT NOT NULL,
  timezone TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inboxes_public_id ON inboxes(public_id);
CREATE INDEX IF NOT EXISTS idx_inboxes_status_expiry ON inboxes(status, expires_at);

CREATE TABLE IF NOT EXISTS inbox_contributions (
  id TEXT PRIMARY KEY,
  inbox_id TEXT NOT NULL REFERENCES inboxes(id) ON DELETE CASCADE,
  sender_name TEXT,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  message_body TEXT NOT NULL,
  paper_style TEXT NOT NULL DEFAULT 'warm-cream',
  stamp_id TEXT NOT NULL DEFAULT 'evergreen-pine',
  virtual_gift_json TEXT,
  media_object_key TEXT,
  media_mime_type TEXT,
  media_type TEXT CHECK(media_type IN ('image','audio')),
  media_byte_size INTEGER,
  reported_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK(status IN ('visible','hidden','deleted')) DEFAULT 'visible',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_inbox_contrib_inbox ON inbox_contributions(inbox_id, created_at);
