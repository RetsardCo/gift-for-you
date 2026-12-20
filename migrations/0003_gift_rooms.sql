-- 0003_gift_rooms.sql
-- Collaborative 3D Christmas Tree Rooms (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  owner_secret_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  host_name TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT 'bright-studio',
  unlock_at TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rooms_public_id ON rooms(public_id);
CREATE INDEX IF NOT EXISTS idx_rooms_status_expires ON rooms(status, expires_at);

CREATE TABLE IF NOT EXISTS room_gifts (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  recipient_name TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  gift_item_id TEXT NOT NULL DEFAULT 'rose',
  gift_reason TEXT NOT NULL DEFAULT '',
  gift_card_design TEXT NOT NULL DEFAULT 'crimson-holly',
  message TEXT NOT NULL DEFAULT '',
  box_color TEXT NOT NULL DEFAULT '#C8232C',
  ribbon_color TEXT NOT NULL DEFAULT 'antique-gold',
  pos_x REAL NOT NULL DEFAULT 2.4,
  pos_z REAL NOT NULL DEFAULT 1.4,
  rotation_y REAL NOT NULL DEFAULT 0.0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_room_gifts_room_id ON room_gifts(room_id, status);
