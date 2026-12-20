import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { DbAdapter, StorageAdapter, StoredObject } from './types';

function normalizeParam(value: unknown): SQLInputValue {
  if (value === undefined) return null;
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  if (typeof value === 'boolean') return value ? 1 : 0;
  return String(value);
}

/**
 * Local SQLite adapter built on Node 22's built-in node:sqlite.
 * Executes the exact same SQL migrations and parameterized queries as Cloudflare D1.
 */
export class SqliteDbAdapter implements DbAdapter {
  public readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
  }

  applyMigrations(migrationsDir: string): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _migrations (
        name TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
    `);

    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const existing = this.db
        .prepare('SELECT name FROM _migrations WHERE name = ?')
        .get(file) as { name: string } | undefined;
      if (existing) continue;

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      this.db.exec(sql);
      this.db
        .prepare('INSERT INTO _migrations (name, applied_at) VALUES (?, ?)')
        .run(file, new Date().toISOString());
    }
  }

  async first<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...params.map(normalizeParam)) as T | undefined;
    return row ?? null;
  }

  async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...params.map(normalizeParam)) as T[];
    return rows;
  }

  async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
    const stmt = this.db.prepare(sql);
    const result = stmt.run(...params.map(normalizeParam));
    return { changes: Number(result.changes ?? 0) };
  }

  close(): void {
    this.db.close();
  }
}

/**
 * Private filesystem object store mirroring Cloudflare R2 locally.
 * Enforces strict path confinement (no path traversal) and stores metadata alongside objects.
 */
export class LocalPrivateStorageAdapter implements StorageAdapter {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
    fs.mkdirSync(this.baseDir, { recursive: true });
  }

  private resolveSafePath(objectKey: string): string {
    if (!/^[a-zA-Z0-9/_-]+(\.[a-zA-Z0-9]+)?$/.test(objectKey) || objectKey.includes('..')) {
      throw new Error('Invalid object key');
    }
    const resolved = path.resolve(this.baseDir, objectKey);
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('Object key escapes storage boundary');
    }
    return resolved;
  }

  async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, data);
    fs.writeFileSync(
      `${filePath}.meta.json`,
      JSON.stringify({ contentType, size: data.byteLength }),
      'utf-8'
    );
  }

  async get(key: string): Promise<StoredObject | null> {
    const filePath = this.resolveSafePath(key);
    if (!fs.existsSync(filePath)) return null;
    const data = fs.readFileSync(filePath);
    let contentType = 'application/octet-stream';
    const metaPath = `${filePath}.meta.json`;
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { contentType?: string };
        if (meta.contentType) contentType = meta.contentType;
      } catch {
        // ignore corrupt meta
      }
    }
    return {
      body: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
      contentType,
      size: data.byteLength,
    };
  }

  async head(key: string): Promise<{ size: number; contentType: string } | null> {
    const filePath = this.resolveSafePath(key);
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    let contentType = 'application/octet-stream';
    const metaPath = `${filePath}.meta.json`;
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as { contentType?: string };
        if (meta.contentType) contentType = meta.contentType;
      } catch {
        // ignore
      }
    }
    return { size: stat.size, contentType };
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    const metaPath = `${filePath}.meta.json`;
    if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
  }
}

/**
 * In-memory storage adapter for ultra-fast unit and security integration tests.
 */
export class MemoryStorageAdapter implements StorageAdapter {
  private readonly store = new Map<string, StoredObject>();

  async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
    this.store.set(key, {
      body: new Uint8Array(data),
      contentType,
      size: data.byteLength,
    });
  }

  async get(key: string): Promise<StoredObject | null> {
    const item = this.store.get(key);
    if (!item) return null;
    return {
      body: new Uint8Array(item.body),
      contentType: item.contentType,
      size: item.size,
    };
  }

  async head(key: string): Promise<{ size: number; contentType: string } | null> {
    const item = this.store.get(key);
    if (!item) return null;
    return { size: item.size, contentType: item.contentType };
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  has(key: string): boolean {
    return this.store.has(key);
  }
}
