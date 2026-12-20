import {
  D1ChunkedStorageAdapter,
  D1DbAdapter,
  R2StorageAdapter,
  type CfD1Database,
  type CfR2Bucket,
} from '../server/adapters/d1';
import { createApiApp } from '../server/api';
import { runScheduledCleanup } from '../server/cleanup';

export interface WorkerEnv {
  DB: CfD1Database;
  MEDIA_BUCKET?: CfR2Bucket;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  APP_ORIGIN?: string;
  PUBLIC_BASE_URL?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  OWNER_TOKEN_PEPPER: string;
  CONTENT_KEK?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (!env.OWNER_TOKEN_PEPPER) {
        return new Response(
          JSON.stringify({ error: { code: 'SERVER_MISCONFIGURED', message: 'Missing server secret configuration.' } }),
          { status: 500, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const storage = env.MEDIA_BUCKET
        ? new R2StorageAdapter(env.MEDIA_BUCKET)
        : new D1ChunkedStorageAdapter(env.DB);

      const api = createApiApp({
        db: new D1DbAdapter(env.DB),
        storage,
        config: {
          ownerTokenPepper: env.OWNER_TOKEN_PEPPER,
          contentKek: env.CONTENT_KEK,
          appOrigin: env.APP_ORIGIN || url.origin,
          publicBaseUrl: env.PUBLIC_BASE_URL || url.origin,
          turnstileSiteKey: env.TURNSTILE_SITE_KEY,
          turnstileSecretKey: env.TURNSTILE_SECRET_KEY,
        },
      });
      return api.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },

  async scheduled(_controller: unknown, env: WorkerEnv): Promise<void> {
    const db = new D1DbAdapter(env.DB);
    const storage = env.MEDIA_BUCKET
      ? new R2StorageAdapter(env.MEDIA_BUCKET)
      : new D1ChunkedStorageAdapter(env.DB);
    await runScheduledCleanup(db, storage);
  },
};
