-- Chunked media blob fallback storage for Cloudflare D1 when R2 (MEDIA_BUCKET) is not enabled.
-- Chunks store base64-encoded slices (<= 384 KB raw / ~512 KB base64) to stay safely within D1 row limits.

CREATE TABLE IF NOT EXISTS media_blobs (
  object_key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  byte_size INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS media_blob_chunks (
  object_key TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  chunk_data TEXT NOT NULL,
  PRIMARY KEY (object_key, chunk_index),
  FOREIGN KEY (object_key) REFERENCES media_blobs(object_key) ON DELETE CASCADE
);
