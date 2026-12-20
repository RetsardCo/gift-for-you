import type { DbAdapter, StorageAdapter, StoredObject } from './types';

// Minimal Cloudflare D1 & R2 structural types so tsc passes without requiring @cloudflare/workers-types globally
export interface CfD1PreparedStatement {
  bind(...values: unknown[]): CfD1PreparedStatement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results?: T[] }>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

export interface CfD1Database {
  prepare(query: string): CfD1PreparedStatement;
}

export interface CfR2ObjectBody {
  size: number;
  httpMetadata?: { contentType?: string };
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface CfR2Bucket {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  get(key: string): Promise<CfR2ObjectBody | null>;
  head(key: string): Promise<{ size: number; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string | string[]): Promise<void>;
}

export class D1DbAdapter implements DbAdapter {
  constructor(private readonly db: CfD1Database) {}

  async first<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const row = await bound.first<T>();
    return row ?? null;
  }

  async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const result = await bound.all<T>();
    return result.results ?? [];
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    const bound = params.length > 0 ? stmt.bind(...params) : stmt;
    const result = await bound.run();
    return { changes: result.meta?.changes ?? 0 };
  }
}

export class R2StorageAdapter implements StorageAdapter {
  constructor(private readonly bucket: CfR2Bucket) {}

  async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
    await this.bucket.put(key, data, {
      httpMetadata: { contentType },
    });
  }

  async get(key: string): Promise<StoredObject | null> {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    const buf = await obj.arrayBuffer();
    return {
      body: new Uint8Array(buf),
      contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
      size: obj.size,
    };
  }

  async head(key: string): Promise<{ size: number; contentType: string } | null> {
    const obj = await this.bucket.head(key);
    if (!obj) return null;
    return {
      size: obj.size,
      contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
    };
  }

  async delete(key: string): Promise<void> {
    await this.bucket.delete(key);
  }
}

// 384 KB raw (~512 KB base64) keeps each chunk row comfortably below D1's 1 MB statement/row limit.
const D1_CHUNK_RAW_BYTES = 384 * 1024;

function bytesToBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Chunked D1 storage adapter used when R2 (`MEDIA_BUCKET`) is not configured.
 * Stores base64-encoded slices in `media_blob_chunks` alongside metadata in `media_blobs`.
 */
export class D1ChunkedStorageAdapter implements StorageAdapter {
  private readonly dbAdapter: D1DbAdapter;

  constructor(db: CfD1Database) {
    this.dbAdapter = new D1DbAdapter(db);
  }

  async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
    await this.dbAdapter.run(`DELETE FROM media_blob_chunks WHERE object_key = ?`, [key]);
    await this.dbAdapter.run(
      `INSERT INTO media_blobs (object_key, content_type, byte_size, created_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(object_key) DO UPDATE SET
         content_type = excluded.content_type,
         byte_size = excluded.byte_size,
         created_at = datetime('now')`,
      [key, contentType, data.byteLength]
    );

    if (data.byteLength === 0) {
      return;
    }

    let chunkIndex = 0;
    for (let offset = 0; offset < data.byteLength; offset += D1_CHUNK_RAW_BYTES) {
      const slice = data.subarray(offset, Math.min(offset + D1_CHUNK_RAW_BYTES, data.byteLength));
      const encoded = bytesToBase64(slice);
      await this.dbAdapter.run(
        `INSERT INTO media_blob_chunks (object_key, chunk_index, chunk_data) VALUES (?, ?, ?)`,
        [key, chunkIndex, encoded]
      );
      chunkIndex += 1;
    }
  }

  async get(key: string): Promise<StoredObject | null> {
    const meta = await this.dbAdapter.first<{ content_type: string; byte_size: number }>(
      `SELECT content_type, byte_size FROM media_blobs WHERE object_key = ?`,
      [key]
    );
    if (!meta) return null;

    const chunks = await this.dbAdapter.all<{ chunk_data: string }>(
      `SELECT chunk_data FROM media_blob_chunks WHERE object_key = ? ORDER BY chunk_index ASC`,
      [key]
    );

    const decoded = chunks.map((c) => base64ToBytes(c.chunk_data));
    const totalLength = decoded.reduce((sum, arr) => sum + arr.byteLength, 0);
    const body = new Uint8Array(totalLength);
    let offset = 0;
    for (const part of decoded) {
      body.set(part, offset);
      offset += part.byteLength;
    }

    return {
      body,
      contentType: meta.content_type || 'application/octet-stream',
      size: meta.byte_size,
    };
  }

  async head(key: string): Promise<{ size: number; contentType: string } | null> {
    const meta = await this.dbAdapter.first<{ content_type: string; byte_size: number }>(
      `SELECT content_type, byte_size FROM media_blobs WHERE object_key = ?`,
      [key]
    );
    if (!meta) return null;
    return {
      size: meta.byte_size,
      contentType: meta.content_type || 'application/octet-stream',
    };
  }

  async delete(key: string): Promise<void> {
    await this.dbAdapter.run(`DELETE FROM media_blob_chunks WHERE object_key = ?`, [key]);
    await this.dbAdapter.run(`DELETE FROM media_blobs WHERE object_key = ?`, [key]);
  }
}
