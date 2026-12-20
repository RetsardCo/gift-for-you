export interface DbAdapter {
  first<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

export interface StoredObject {
  body: Uint8Array;
  contentType: string;
  size: number;
}

export interface StorageAdapter {
  put(key: string, data: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  head(key: string): Promise<{ size: number; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

export interface RuntimeConfig {
  ownerTokenPepper: string;
  contentKek?: string;
  appOrigin: string;
  publicBaseUrl: string;
  turnstileSiteKey?: string;
  turnstileSecretKey?: string;
  now?: () => number;
}
