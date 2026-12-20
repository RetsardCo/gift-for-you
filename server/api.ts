import { Hono, type Context } from 'hono';
import {
  AbuseReportRequestSchema,
  AddRoomGiftRequestSchema,
  ALLOWED_AUDIO_MIMES,
  ALLOWED_IMAGE_MIMES,
  CreateContributionRequestSchema,
  CreateGiftRequestSchema,
  CreateInboxRequestSchema,
  CreateRoomRequestSchema,
  DecorationConfigSchema,
  DEFAULT_DECORATION,
  MUSIC_CATALOG_TABS,
  PRODUCT_LIMITS,
  ReorderMediaRequestSchema,
  UpdateGiftRequestSchema,
  UpdateRoomGiftPositionSchema,
  UploadAuthorizeRequestSchema,
  UploadCompleteRequestSchema,
  type DecorationConfig,
  type GiftMediaItem,
  type GiftStatus,
  type MusicCatalogTab,
  type OwnerGiftView,
  type RoomGiftItem,
  type RoomView,
  type SafeGiftMetadata,
  type UnlockedGiftContent,
  type VirtualGift,
} from '../shared/types';
import {
  getMusicCatalogTab,
  parseAttachedSongJson,
  resolveFreshPreview,
  searchMusicTracks,
  validateSearchQuery,
  validateTrackId,
} from './music';
import {
  clampRoomGiftPosition,
  type GiftCardDesignId,
  type GiftItemId,
  type PhotoFrameStyleId,
  type RoomTheme,
} from '../shared/giftCatalog';
import {
  computeGiftExpirationIso,
  getDefaultChristmasDate,
  isUnlockTimeReached,
  isValidTimeZone,
  localDateTimeToUtcIso,
} from '../shared/time';
import {
  createSignedSessionToken,
  decryptLetterEnvelope,
  detectSafeMediaSignature,
  encryptLetterEnvelope,
  generateEntityId,
  generateOwnerSecret,
  generatePublicId,
  hashOwnerSecret,
  verifyOwnerSecret,
  verifySignedSessionToken,
  type OwnerSessionPayload,
} from '../shared/crypto';
import type { DbAdapter, RuntimeConfig, StorageAdapter } from './adapters/types';

interface RateBucket {
  count: number;
  resetAt: number;
}

class MemoryRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();

  check(key: string, limit: number, windowMs: number, nowMs: number): { allowed: boolean; retryAfterSec: number } {
    const existing = this.buckets.get(key);
    if (!existing || nowMs >= existing.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: nowMs + windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }
    if (existing.count >= limit) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
      };
    }
    existing.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }
}

interface GiftRow {
  id: string;
  public_id: string;
  owner_secret_hash: string;
  status: GiftStatus;
  recipient_name: string;
  sender_name: string;
  dedication: string | null;
  delivery_style: 'envelope' | 'parcel' | 'gift_box';
  theme_id: SafeGiftMetadata['themeId'];
  decoration_json: string;
  letter_content: string;
  letter_encrypted: number;
  wrapped_dek: string | null;
  virtual_gifts_json: string;
  unlock_at: string;
  timezone: string;
  opened_count: number;
  first_opened_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  expires_at: string | null;
}

interface MediaRow {
  id: string;
  gift_id: string;
  object_key: string;
  media_type: 'image' | 'audio';
  mime_type: string;
  byte_size: number;
  duration_seconds: number | null;
  display_order: number;
  caption: string | null;
  created_at: string;
}

interface InboxRow {
  id: string;
  public_id: string;
  owner_secret_hash: string;
  display_name: string;
  prompt_message: string;
  theme_id: SafeGiftMetadata['themeId'];
  allow_anonymous: number;
  accepting_contributions: number;
  status: 'active' | 'closed' | 'deleted' | 'expired';
  unlock_at: string;
  timezone: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
}

interface ContributionRow {
  id: string;
  inbox_id: string;
  sender_name: string | null;
  is_anonymous: number;
  message_body: string;
  paper_style: string;
  stamp_id: string;
  virtual_gift_json: string | null;
  media_object_key: string | null;
  media_mime_type: string | null;
  media_type: 'image' | 'audio' | null;
  media_byte_size: number | null;
  photo_frame_style?: PhotoFrameStyleId | null;
  photo_caption?: string | null;
  song_json?: string | null;
  reported_count: number;
  status: 'visible' | 'hidden' | 'deleted';
  created_at: string;
}

const OWNER_COOKIE_NAME = 'cpo_owner_session';
const INBOX_COOKIE_NAME = 'cpo_inbox_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getClientIp(c: Context): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  );
}

function parseDecoration(raw: string): DecorationConfig {
  try {
    const parsed = JSON.parse(raw);
    const result = DecorationConfigSchema.safeParse(parsed);
    return result.success ? result.data : { ...DEFAULT_DECORATION };
  } catch {
    return { ...DEFAULT_DECORATION };
  }
}

function parseVirtualGifts(raw: string): VirtualGift[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VirtualGift[]) : [];
  } catch {
    return [];
  }
}

function buildCookieString(name: string, value: string, maxAgeSeconds: number, isSecure: boolean): string {
  const parts = [`${name}=${encodeURIComponent(value)}`, 'Path=/', 'HttpOnly', `Max-Age=${maxAgeSeconds}`];
  if (isSecure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function isOriginAllowed(c: Context, appOrigin: string): boolean {
  const origin = c.req.header('origin');
  if (!origin) return true; // Non-CORS same-origin or server-to-server request
  const host = c.req.header('x-forwarded-host') || c.req.header('host');
  if (host) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host === host) return true;
    } catch {
      return false;
    }
  }
  if (appOrigin && origin === appOrigin) return true;
  if (origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000') return true;
  return false;
}

async function verifyTurnstileIfConfigured(
  token: string | undefined,
  remoteIp: string,
  config: RuntimeConfig
): Promise<boolean> {
  if (!config.turnstileSecretKey) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({
      secret: config.turnstileSecretKey,
      response: token,
      remoteip: remoteIp,
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

export interface ApiDependencies {
  db: DbAdapter;
  storage: StorageAdapter;
  config: RuntimeConfig;
}

export function createApiApp(deps: ApiDependencies) {
  const app = new Hono<{ Variables: { requestId: string } }>();
  const limiter = new MemoryRateLimiter();
  const getNowMs = () => (deps.config.now ? deps.config.now() : Date.now());

  function apiError(
    c: Context,
    status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 423 | 429 | 500,
    code: string,
    message: string,
    extra?: Record<string, unknown>
  ) {
    const requestId = c.get('requestId') || generateEntityId();
    return c.json(
      {
        error: {
          code,
          message,
          requestId,
          ...extra,
        },
      },
      status
    );
  }

  // Request ID + strict CORS + privacy cache headers + safe structured logging
  app.use('/api/v1/*', async (c, next) => {
    const requestId = generateEntityId();
    c.set('requestId', requestId);
    const start = Date.now();

    const origin = c.req.header('origin');
    if (origin) {
      if (!isOriginAllowed(c, deps.config.appOrigin)) {
        return apiError(c, 403, 'ORIGIN_FORBIDDEN', 'Origin not allowed');
      }
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header('Vary', 'Origin');
      c.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
      c.header(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, Idempotency-Key, X-Requested-With, X-Upload-Token'
      );
    }

    if (c.req.method === 'OPTIONS') {
      return c.body(null, 204);
    }

    c.header('X-Request-Id', requestId);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Cache-Control', 'private, no-store');

    try {
      await next();
    } catch {
      // Never leak stack traces, secrets, or SQL details
      return apiError(c, 500, 'INTERNAL_ERROR', 'An unexpected server error occurred');
    } finally {
      const elapsed = Date.now() - start;
      // Safe metadata-only log (never logs bodies, cookies, secrets, or letter content)
      if (process.env.NODE_ENV !== 'test') {
        console.info(
          JSON.stringify({
            requestId,
            method: c.req.method,
            path: c.req.path,
            status: c.res.status,
            latencyMs: elapsed,
          })
        );
      }
    }
  });

  // Helper: authenticate owner from Authorization Bearer OR HttpOnly cookie (with CSRF check on mutations)
  async function requireOwnerSession(
    c: Context,
    scope: 'gift' | 'inbox',
    publicId: string
  ): Promise<OwnerSessionPayload | null> {
    const authHeader = c.req.header('authorization');
    let token: string | undefined;
    let viaCookie = false;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else {
      const cookies = parseCookies(c.req.header('cookie'));
      token = cookies[scope === 'gift' ? OWNER_COOKIE_NAME : INBOX_COOKIE_NAME];
      viaCookie = Boolean(token);
    }

    if (!token) return null;

    // CSRF protection for cookie-authenticated mutations
    const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(c.req.method);
    if (viaCookie && isMutation) {
      const origin = c.req.header('origin');
      const requestedWith = c.req.header('x-requested-with');
      if (origin && !isOriginAllowed(c, deps.config.appOrigin)) {
        return null;
      }
      if (!origin && requestedWith !== 'ChristmasPostOffice') {
        return null;
      }
    }

    const verified = await verifySignedSessionToken(token, deps.config.ownerTokenPepper);
    if (!verified || verified.scope !== scope || verified.publicId !== publicId) {
      return null;
    }
    return verified;
  }

  async function recordAudit(giftId: string, eventType: string) {
    await deps.db.run(
      `INSERT INTO owner_audit_events (id, gift_id, event_type, created_at) VALUES (?, ?, ?, ?)`,
      [generateEntityId(), giftId, eventType, new Date(getNowMs()).toISOString()]
    );
  }

  async function resolveLetterText(row: GiftRow): Promise<string> {
    if (row.letter_encrypted === 1 && row.wrapped_dek && deps.config.contentKek) {
      return decryptLetterEnvelope(row.letter_content, row.wrapped_dek, deps.config.contentKek);
    }
    return row.letter_content;
  }

  async function storeLetterText(
    plaintext: string
  ): Promise<{ content: string; encrypted: number; wrappedDek: string | null }> {
    if (deps.config.contentKek && plaintext.length > 0) {
      const { ciphertext, wrappedDek } = await encryptLetterEnvelope(
        plaintext,
        deps.config.contentKek
      );
      return { content: ciphertext, encrypted: 1, wrappedDek };
    }
    return { content: plaintext, encrypted: 0, wrappedDek: null };
  }

  function resolveUnlockIso(input: {
    unlockLocalDate?: string;
    unlockLocalTime?: string;
    unlockAtUtc?: string;
    timezone: string;
  }): string {
    if (!isValidTimeZone(input.timezone)) {
      throw new Error('Invalid IANA timezone');
    }
    if (input.unlockAtUtc) {
      const parsed = Date.parse(input.unlockAtUtc);
      if (Number.isNaN(parsed)) throw new Error('Invalid unlock UTC date');
      return new Date(parsed).toISOString();
    }
    const localDate = input.unlockLocalDate ?? getDefaultChristmasDate(new Date(getNowMs()));
    const localTime = input.unlockLocalTime ?? '09:00';
    return localDateTimeToUtcIso(localDate, localTime, input.timezone);
  }

  function buildGiftMediaItems(publicId: string, rows: MediaRow[]): GiftMediaItem[] {
    return rows.map((m) => ({
      id: m.id,
      type: m.media_type,
      mimeType: m.mime_type,
      byteSize: m.byte_size,
      durationSeconds: m.duration_seconds,
      displayOrder: m.display_order,
      caption: m.caption ?? '',
      url: `/api/v1/gifts/${encodeURIComponent(publicId)}/media/${encodeURIComponent(m.id)}`,
    }));
  }

  // =========================================================================
  // 1. HEALTH & PUBLIC RUNTIME CONFIG (NO SECRETS)
  // =========================================================================
  app.get('/api/v1/health', async (c) => {
    const dbCheck = await deps.db.first<{ ok: number }>('SELECT 1 as ok');
    return c.json({
      status: dbCheck?.ok === 1 ? 'ok' : 'degraded',
      serverTime: new Date(getNowMs()).toISOString(),
      turnstileSiteKey: deps.config.turnstileSiteKey || null,
      limits: PRODUCT_LIMITS,
    });
  });

  // =========================================================================
  // 2. GIFT CREATION & LIFECYCLE
  // =========================================================================
  app.post('/api/v1/gifts', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`create_gift:${ip}`, 30, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      c.header('Retry-After', String(rate.retryAfterSec));
      return apiError(c, 429, 'RATE_LIMITED', 'Too many deliveries created recently. Please wait a moment.');
    }

    // Idempotency support
    const idempotencyKey = c.req.header('idempotency-key')?.trim();
    if (idempotencyKey) {
      if (idempotencyKey.length > 128) {
        return apiError(c, 400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency key is too long');
      }
      const cached = await deps.db.first<{ response_json: string }>(
        `SELECT response_json FROM idempotency_keys WHERE key = ? AND expires_at > ?`,
        [idempotencyKey, new Date(nowMs).toISOString()]
      );
      if (cached) {
        return c.json(JSON.parse(cached.response_json), 201);
      }
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Request body must be valid JSON');
    }

    const parsed = CreateGiftRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid input', {
        issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }

    const input = parsed.data;
    const turnstileOk = await verifyTurnstileIfConfigured(input.turnstileToken, ip, deps.config);
    if (!turnstileOk) {
      return apiError(c, 403, 'TURNSTILE_FAILED', 'Verification challenge failed. Please try again.');
    }

    let unlockAtIso: string;
    try {
      unlockAtIso = resolveUnlockIso({
        unlockLocalDate: input.unlockLocalDate,
        unlockLocalTime: input.unlockLocalTime,
        unlockAtUtc: input.unlockAtUtc,
        timezone: input.timezone,
      });
    } catch (err) {
      return apiError(
        c,
        422,
        'INVALID_SCHEDULE',
        err instanceof Error ? err.message : 'Invalid unlock date or timezone'
      );
    }

    const hasGiftItem = Boolean(input.decoration?.giftItemId);
    if (input.publishNow && input.letterContent.trim().length === 0 && !hasGiftItem) {
      return apiError(c, 422, 'LETTER_REQUIRED', 'Please add a 3D gift or write a letter before publishing your delivery.');
    }

    const id = generateEntityId();
    const publicId = generatePublicId();
    const ownerSecret = generateOwnerSecret();
    const ownerSecretHash = await hashOwnerSecret(ownerSecret, deps.config.ownerTokenPepper);

    const status: GiftStatus = input.publishNow ? 'published' : 'draft';
    const nowIso = new Date(nowMs).toISOString();
    const publishedAt = input.publishNow ? nowIso : null;
    const expiresAt = computeGiftExpirationIso(status, unlockAtIso, nowMs);

    const decoration = DecorationConfigSchema.parse({
      ...DEFAULT_DECORATION,
      ...(input.decoration ?? {}),
    });

    const storedLetter = await storeLetterText(input.letterContent);

    await deps.db.run(
      `INSERT INTO gifts (
        id, public_id, owner_secret_hash, status, recipient_name, sender_name, dedication,
        delivery_style, theme_id, decoration_json, letter_content, letter_encrypted, wrapped_dek,
        virtual_gifts_json, unlock_at, timezone, opened_count, version,
        created_at, updated_at, published_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?)`,
      [
        id,
        publicId,
        ownerSecretHash,
        status,
        input.recipientName,
        input.senderName,
        input.dedication || null,
        input.deliveryStyle,
        input.themeId,
        JSON.stringify(decoration),
        storedLetter.content,
        storedLetter.encrypted,
        storedLetter.wrappedDek,
        JSON.stringify(input.virtualGifts ?? []),
        unlockAtIso,
        input.timezone,
        nowIso,
        nowIso,
        publishedAt,
        expiresAt,
      ]
    );

    await recordAudit(id, status === 'published' ? 'created_and_published' : 'created_draft');

    // Issue immediate owner session token so the creator can upload photos/audio seamlessly
    const sessionToken = await createSignedSessionToken(
      'gift',
      publicId,
      deps.config.ownerTokenPepper,
      7200
    );
    const isSecure = c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https';
    c.header('Set-Cookie', buildCookieString(OWNER_COOKIE_NAME, sessionToken, 7200, isSecure));

    const payload = {
      publicId,
      status,
      unlockAt: unlockAtIso,
      timezone: input.timezone,
      expiresAt,
      ownerSecret, // Shown ONCE only!
      ownerSessionToken: sessionToken,
      recipientPath: `/gift/${publicId}`,
      ownerPath: `/manage/${publicId}#${ownerSecret}`,
    };

    if (idempotencyKey) {
      const idemExpires = new Date(nowMs + 24 * 3600_000).toISOString();
      await deps.db.run(
        `INSERT OR REPLACE INTO idempotency_keys (key, gift_public_id, response_json, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
        [idempotencyKey, publicId, JSON.stringify(payload), nowIso, idemExpires]
      );
    }

    return c.json(payload, 201);
  });

  // =========================================================================
  // 3. RECIPIENT ENDPOINTS (STRICT SERVER-AUTHORITATIVE TIME LOCK)
  // =========================================================================
  app.get('/api/v1/gifts/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ?`,
      [publicId]
    );

    if (!gift || gift.status === 'deleted') {
      return apiError(c, 404, 'GIFT_NOT_FOUND', 'We could not find a Christmas delivery at this link.');
    }

    if (gift.status === 'revoked') {
      return apiError(c, 403, 'GIFT_REVOKED', 'This delivery was withdrawn by its sender.', {
        state: 'revoked',
      });
    }

    if (gift.status === 'expired' || (gift.expires_at && nowMs >= Date.parse(gift.expires_at))) {
      return apiError(c, 410 as 403, 'GIFT_EXPIRED', 'This delivery has expired and is no longer available.', {
        state: 'expired',
      });
    }

    if (gift.status === 'draft') {
      return apiError(c, 404, 'GIFT_NOT_PUBLISHED', 'This delivery has not been dispatched yet.');
    }

    const decoration = parseDecoration(gift.decoration_json);
    const unlocked = isUnlockTimeReached(gift.unlock_at, nowMs);

    // Strictly non-sensitive envelope metadata only!
    // Never includes letter, dedication, virtual gifts, media metadata, filenames, object keys, or URLs.
    const metadata: SafeGiftMetadata = {
      state: unlocked ? 'unlocked' : 'locked',
      publicId: gift.public_id,
      recipientName: gift.recipient_name,
      senderName: gift.sender_name,
      deliveryStyle: gift.delivery_style,
      themeId: gift.theme_id,
      decoration: {
        ribbonColor: decoration.ribbonColor,
        waxSeal: decoration.waxSeal,
        stampId: decoration.stampId,
        ornamentId: decoration.ornamentId,
        packageColor: decoration.packageColor,
        postmarkCity: decoration.postmarkCity,
        giftCardDesign: decoration.giftCardDesign,
      },
      unlockAt: gift.unlock_at,
      serverTime: nowIso,
      timezone: gift.timezone,
    };

    return c.json(metadata, 200);
  });

  app.get('/api/v1/gifts/:publicId/content', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ?`,
      [publicId]
    );

    if (!gift || gift.status === 'deleted' || gift.status === 'draft') {
      return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');
    }
    if (gift.status === 'revoked') {
      return apiError(c, 403, 'GIFT_REVOKED', 'This delivery has been revoked by the sender.');
    }
    if (gift.status === 'expired' || (gift.expires_at && nowMs >= Date.parse(gift.expires_at))) {
      return apiError(c, 403, 'GIFT_EXPIRED', 'This delivery has expired.');
    }

    // CRITICAL: Server-authoritative UTC time-lock enforcement
    if (!isUnlockTimeReached(gift.unlock_at, nowMs)) {
      return apiError(
        c,
        423,
        'GIFT_LOCKED',
        'This Christmas delivery is sealed until its scheduled opening time.',
        {
          state: 'locked',
          unlockAt: gift.unlock_at,
          serverTime: nowIso,
        }
      );
    }

    const mediaRows = await deps.db.all<MediaRow>(
      `SELECT * FROM gift_media WHERE gift_id = ? ORDER BY display_order ASC, created_at ASC`,
      [gift.id]
    );
    const decoration = parseDecoration(gift.decoration_json);
    const letterBody = await resolveLetterText(gift);

    const content: UnlockedGiftContent = {
      state: 'unlocked',
      publicId: gift.public_id,
      recipientName: gift.recipient_name,
      senderName: gift.sender_name,
      dedication: gift.dedication ?? '',
      deliveryStyle: gift.delivery_style,
      themeId: gift.theme_id,
      unlockAt: gift.unlock_at,
      serverTime: nowIso,
      timezone: gift.timezone,
      letter: {
        body: letterBody,
        paperStyle: decoration.paperStyle,
        letterFont: decoration.letterFont,
        inkColor: decoration.inkColor,
        signature: decoration.signature || gift.sender_name,
        letterDateLabel: decoration.letterDateLabel || 'December 25',
      },
      decoration,
      virtualGifts: parseVirtualGifts(gift.virtual_gifts_json),
      media: buildGiftMediaItems(gift.public_id, mediaRows),
    };

    return c.json(content, 200);
  });

  app.post('/api/v1/gifts/:publicId/open', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ?`,
      [publicId]
    );

    if (!gift || gift.status !== 'published') {
      return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');
    }
    if (!isUnlockTimeReached(gift.unlock_at, nowMs)) {
      return apiError(c, 423, 'GIFT_LOCKED', 'Delivery is still sealed.');
    }

    await deps.db.run(
      `UPDATE gifts
       SET opened_count = opened_count + 1,
           first_opened_at = COALESCE(first_opened_at, ?)
       WHERE id = ?`,
      [nowIso, gift.id]
    );

    return c.json({ ok: true, serverTime: nowIso }, 200);
  });

  // Private media streaming endpoint: independently verifies gift status, ownership/unlock, and cross-gift isolation
  app.get('/api/v1/gifts/:publicId/media/:mediaId', async (c) => {
    const publicId = c.req.param('publicId');
    const mediaId = c.req.param('mediaId');
    const nowMs = getNowMs();

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ?`,
      [publicId]
    );

    if (!gift || gift.status === 'deleted') {
      return apiError(c, 404, 'MEDIA_NOT_FOUND', 'Media not found.');
    }

    // Check if requester is authenticated owner (owners may preview their own uploaded media before unlock)
    const ownerSession = await requireOwnerSession(c, 'gift', publicId);
    const isOwner = Boolean(ownerSession);

    if (!isOwner) {
      if (gift.status === 'revoked') {
        return apiError(c, 403, 'GIFT_REVOKED', 'Delivery has been revoked.');
      }
      if (gift.status === 'expired' || (gift.expires_at && nowMs >= Date.parse(gift.expires_at))) {
        return apiError(c, 403, 'GIFT_EXPIRED', 'Delivery has expired.');
      }
      if (gift.status !== 'published') {
        return apiError(c, 404, 'MEDIA_NOT_FOUND', 'Media not found.');
      }
      if (!isUnlockTimeReached(gift.unlock_at, nowMs)) {
        return apiError(c, 423, 'GIFT_LOCKED', 'Media is locked until the scheduled opening time.');
      }
    }

    // Cross-gift isolation: media row MUST belong to this exact gift_id
    const media = await deps.db.first<MediaRow>(
      `SELECT * FROM gift_media WHERE id = ? AND gift_id = ?`,
      [mediaId, gift.id]
    );
    if (!media) {
      return apiError(c, 404, 'MEDIA_NOT_FOUND', 'Media not found for this delivery.');
    }

    const obj = await deps.storage.get(media.object_key);
    if (!obj) {
      return apiError(c, 404, 'MEDIA_OBJECT_MISSING', 'Stored media object no longer exists.');
    }

    const headers = new Headers();
    headers.set('Content-Type', media.mime_type);
    headers.set('Content-Length', String(obj.size));
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Disposition', 'inline');
    return new Response(obj.body as unknown as BodyInit, { status: 200, headers });
  });

  // =========================================================================
  // 4. OWNER AUTHENTICATION & MANAGEMENT ENDPOINTS
  // =========================================================================
  app.post('/api/v1/owner/session', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`owner_auth:${ip}`, 20, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      c.header('Retry-After', String(rate.retryAfterSec));
      return apiError(c, 429, 'RATE_LIMITED', 'Too many authentication attempts. Please wait.');
    }

    let body: { publicId?: string; ownerSecret?: string };
    try {
      body = (await c.req.json()) as { publicId?: string; ownerSecret?: string };
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const publicId = body.publicId?.trim();
    const ownerSecret = body.ownerSecret?.trim();
    if (!publicId || !ownerSecret) {
      return apiError(c, 401, 'INVALID_CREDENTIALS', 'Public ID and owner secret are required.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!gift) {
      return apiError(c, 401, 'INVALID_CREDENTIALS', 'Invalid delivery link or owner secret.');
    }

    const valid = await verifyOwnerSecret(
      ownerSecret,
      gift.owner_secret_hash,
      deps.config.ownerTokenPepper
    );
    if (!valid) {
      return apiError(c, 401, 'INVALID_CREDENTIALS', 'Invalid delivery link or owner secret.');
    }

    const token = await createSignedSessionToken('gift', publicId, deps.config.ownerTokenPepper, 7200);
    const isSecure = c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https';
    c.header('Set-Cookie', buildCookieString(OWNER_COOKIE_NAME, token, 7200, isSecure));

    await recordAudit(gift.id, 'owner_authenticated');

    return c.json({
      authenticated: true,
      publicId,
      ownerSessionToken: token,
      expiresInSeconds: 7200,
    });
  });

  app.post('/api/v1/owner/logout', (c) => {
    const isSecure = c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https';
    c.header('Set-Cookie', buildCookieString(OWNER_COOKIE_NAME, '', 0, isSecure));
    return c.json({ ok: true });
  });

  app.get('/api/v1/owner/gifts/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) {
      return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!gift) {
      return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');
    }

    const mediaRows = await deps.db.all<MediaRow>(
      `SELECT * FROM gift_media WHERE gift_id = ? ORDER BY display_order ASC, created_at ASC`,
      [gift.id]
    );
    const auditRows = await deps.db.all<{ id: string; event_type: string; created_at: string }>(
      `SELECT id, event_type, created_at FROM owner_audit_events WHERE gift_id = ? ORDER BY created_at DESC LIMIT 30`,
      [gift.id]
    );

    const nowMs = getNowMs();
    const view: OwnerGiftView = {
      publicId: gift.public_id,
      status: gift.status,
      recipientName: gift.recipient_name,
      senderName: gift.sender_name,
      dedication: gift.dedication ?? '',
      deliveryStyle: gift.delivery_style,
      themeId: gift.theme_id,
      decoration: parseDecoration(gift.decoration_json),
      letterContent: await resolveLetterText(gift),
      virtualGifts: parseVirtualGifts(gift.virtual_gifts_json),
      unlockAt: gift.unlock_at,
      timezone: gift.timezone,
      serverTime: new Date(nowMs).toISOString(),
      isUnlocked: isUnlockTimeReached(gift.unlock_at, nowMs),
      openedCount: gift.opened_count,
      firstOpenedAt: gift.first_opened_at,
      version: gift.version,
      createdAt: gift.created_at,
      updatedAt: gift.updated_at,
      publishedAt: gift.published_at,
      expiresAt: gift.expires_at,
      media: buildGiftMediaItems(gift.public_id, mediaRows),
      auditEvents: auditRows.map((e) => ({
        id: e.id,
        eventType: e.event_type,
        createdAt: e.created_at,
      })),
    };

    return c.json(view, 200);
  });

  async function handleOwnerPatchGift(c: Context) {
    const publicId = c.req.param('publicId');
    if (!publicId) {
      return apiError(c, 400, 'INVALID_PUBLIC_ID', 'Gift ID is required.');
    }
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) {
      return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!gift) {
      return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');
    }
    if (gift.status === 'expired') {
      return apiError(c, 409, 'GIFT_EXPIRED', 'Expired deliveries cannot be edited.');
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = UpdateGiftRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid input');
    }
    const patch = parsed.data;

    if (patch.expectedVersion !== undefined && patch.expectedVersion !== gift.version) {
      return apiError(
        c,
        409,
        'STALE_VERSION',
        'This delivery was updated elsewhere. Refresh to load the latest version.'
      );
    }

    const nextTimezone = patch.timezone ?? gift.timezone;
    let nextUnlockAt = gift.unlock_at;
    if (patch.unlockAtUtc || patch.unlockLocalDate || patch.unlockLocalTime || patch.timezone) {
      try {
        nextUnlockAt = resolveUnlockIso({
          unlockLocalDate: patch.unlockLocalDate,
          unlockLocalTime: patch.unlockLocalTime,
          unlockAtUtc: patch.unlockAtUtc ?? (patch.unlockLocalDate ? undefined : gift.unlock_at),
          timezone: nextTimezone,
        });
      } catch (err) {
        return apiError(
          c,
          422,
          'INVALID_SCHEDULE',
          err instanceof Error ? err.message : 'Invalid schedule'
        );
      }
    }

    const existingDecoration = parseDecoration(gift.decoration_json);
    const nextDecoration = DecorationConfigSchema.parse({
      ...existingDecoration,
      ...(patch.decoration ?? {}),
    });

    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();
    const nextLetter =
      patch.letterContent !== undefined
        ? await storeLetterText(patch.letterContent)
        : {
            content: gift.letter_content,
            encrypted: gift.letter_encrypted,
            wrappedDek: gift.wrapped_dek,
          };

    const nextExpiresAt = computeGiftExpirationIso(
      gift.status === 'published' ? 'published' : 'draft',
      nextUnlockAt,
      nowMs
    );

    await deps.db.run(
      `UPDATE gifts SET
        recipient_name = ?,
        sender_name = ?,
        dedication = ?,
        delivery_style = ?,
        theme_id = ?,
        decoration_json = ?,
        letter_content = ?,
        letter_encrypted = ?,
        wrapped_dek = ?,
        virtual_gifts_json = ?,
        unlock_at = ?,
        timezone = ?,
        expires_at = ?,
        version = version + 1,
        updated_at = ?
      WHERE id = ?`,
      [
        patch.recipientName ?? gift.recipient_name,
        patch.senderName ?? gift.sender_name,
        patch.dedication !== undefined ? patch.dedication || null : gift.dedication,
        patch.deliveryStyle ?? gift.delivery_style,
        patch.themeId ?? gift.theme_id,
        JSON.stringify(nextDecoration),
        nextLetter.content,
        nextLetter.encrypted,
        nextLetter.wrappedDek,
        patch.virtualGifts !== undefined
          ? JSON.stringify(patch.virtualGifts)
          : gift.virtual_gifts_json,
        nextUnlockAt,
        nextTimezone,
        nextExpiresAt,
        nowIso,
        gift.id,
      ]
    );

    await recordAudit(gift.id, 'updated_gift');

    return c.json({
      ok: true,
      publicId,
      version: gift.version + 1,
      unlockAt: nextUnlockAt,
      timezone: nextTimezone,
      updatedAt: nowIso,
    });
  }

  app.patch('/api/v1/owner/gifts/:publicId', handleOwnerPatchGift);
  app.patch('/api/v1/gifts/:publicId', handleOwnerPatchGift);

  app.post('/api/v1/gifts/:publicId/publish', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) {
      return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!gift) return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');
    if (gift.status === 'expired') {
      return apiError(c, 409, 'GIFT_EXPIRED', 'Expired deliveries cannot be published.');
    }

    const letterBody = await resolveLetterText(gift);
    if (letterBody.trim().length === 0) {
      return apiError(c, 422, 'LETTER_REQUIRED', 'Write a letter before publishing.');
    }

    // Retry-safe: publishing an already published gift returns 200 cleanly
    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = computeGiftExpirationIso('published', gift.unlock_at, nowMs);

    if (gift.status !== 'published') {
      await deps.db.run(
        `UPDATE gifts
         SET status = 'published', published_at = COALESCE(published_at, ?), expires_at = ?, updated_at = ?, version = version + 1
         WHERE id = ?`,
        [nowIso, expiresAt, nowIso, gift.id]
      );
      await recordAudit(gift.id, 'published');
    }

    return c.json({
      ok: true,
      publicId,
      status: 'published',
      unlockAt: gift.unlock_at,
      expiresAt,
      recipientPath: `/gift/${publicId}`,
    });
  });

  app.post('/api/v1/gifts/:publicId/revoke', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) {
      return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!gift) return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');

    const nowIso = new Date(getNowMs()).toISOString();
    await deps.db.run(
      `UPDATE gifts SET status = 'revoked', updated_at = ?, version = version + 1 WHERE id = ?`,
      [nowIso, gift.id]
    );
    await recordAudit(gift.id, 'revoked');

    return c.json({ ok: true, publicId, status: 'revoked' });
  });

  app.delete('/api/v1/gifts/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) {
      return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ?`,
      [publicId]
    );
    // Retry-safe deletion
    if (!gift || gift.status === 'deleted') {
      return c.json({ ok: true, publicId, status: 'deleted' });
    }

    const mediaRows = await deps.db.all<MediaRow>(
      `SELECT * FROM gift_media WHERE gift_id = ?`,
      [gift.id]
    );
    for (const m of mediaRows) {
      await deps.storage.delete(m.object_key);
    }

    const ticketRows = await deps.db.all<{ object_key: string }>(
      `SELECT object_key FROM upload_tickets WHERE gift_id = ?`,
      [gift.id]
    );
    for (const t of ticketRows) {
      await deps.storage.delete(t.object_key);
    }

    const nowIso = new Date(getNowMs()).toISOString();
    await deps.db.run(`DELETE FROM gift_media WHERE gift_id = ?`, [gift.id]);
    await deps.db.run(`DELETE FROM upload_tickets WHERE gift_id = ?`, [gift.id]);
    await deps.db.run(
      `UPDATE gifts
       SET status = 'deleted',
           recipient_name = '[deleted]',
           sender_name = '[deleted]',
           dedication = NULL,
           letter_content = '',
           wrapped_dek = NULL,
           virtual_gifts_json = '[]',
           updated_at = ?
       WHERE id = ?`,
      [nowIso, gift.id]
    );
    await recordAudit(gift.id, 'deleted_and_purged_media');

    return c.json({ ok: true, publicId, status: 'deleted' });
  });

  // =========================================================================
  // 5. PRIVATE MEDIA UPLOAD FLOW (TICKET -> SINGLE-OBJECT PUT -> FINALIZE)
  // =========================================================================
  app.post('/api/v1/owner/gifts/:publicId/uploads', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) {
      return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');
    }

    const rate = limiter.check(`upload_auth:${publicId}`, 40, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      c.header('Retry-After', String(rate.retryAfterSec));
      return apiError(c, 429, 'RATE_LIMITED', 'Too many upload requests. Please slow down.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status IN ('draft','published')`,
      [publicId]
    );
    if (!gift) return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found or inactive.');

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = UploadAuthorizeRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid upload parameters');
    }
    const req = parsed.data;
    const normalizedMime = req.mimeType.split(';')[0].trim().toLowerCase();

    // Validate MIME & quotas server-side
    if (req.mediaType === 'image') {
      if (!(ALLOWED_IMAGE_MIMES as readonly string[]).includes(normalizedMime)) {
        return apiError(c, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG, and WebP images are permitted.');
      }
      if (req.byteSize > PRODUCT_LIMITS.MAX_IMAGE_BYTES) {
        return apiError(c, 413, 'FILE_TOO_LARGE', 'Each photo must be 5 MB or smaller.');
      }
      const existingImages = await deps.db.first<{ cnt: number }>(
        `SELECT COUNT(*) as cnt FROM gift_media WHERE gift_id = ? AND media_type = 'image'`,
        [gift.id]
      );
      if ((existingImages?.cnt ?? 0) >= PRODUCT_LIMITS.MAX_PHOTOS_PER_GIFT) {
        return apiError(
          c,
          409,
          'MEDIA_QUOTA_EXCEEDED',
          `You can attach up to ${PRODUCT_LIMITS.MAX_PHOTOS_PER_GIFT} photos per delivery.`
        );
      }
    } else {
      if (!(ALLOWED_AUDIO_MIMES as readonly string[]).includes(normalizedMime)) {
        return apiError(c, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Only MP3, WebM, OGG, WAV, or M4A audio is permitted.');
      }
      if (req.byteSize > PRODUCT_LIMITS.MAX_AUDIO_BYTES) {
        return apiError(c, 413, 'FILE_TOO_LARGE', 'Audio attachments must be 10 MB or smaller.');
      }
      const existingAudio = await deps.db.first<{ cnt: number }>(
        `SELECT COUNT(*) as cnt FROM gift_media WHERE gift_id = ? AND media_type = 'audio'`,
        [gift.id]
      );
      if ((existingAudio?.cnt ?? 0) >= PRODUCT_LIMITS.MAX_AUDIO_PER_GIFT) {
        return apiError(
          c,
          409,
          'MEDIA_QUOTA_EXCEEDED',
          'Each delivery supports 1 audio recording. Delete the existing recording first to replace it.'
        );
      }
    }

    const uploadId = generateEntityId();
    // Server-generated opaque object key (never uses user filename)
    const objectKey = `gifts/${gift.id}/${req.mediaType}/${generatePublicId()}`;
    const expiresAt = new Date(nowMs + 10 * 60_000).toISOString(); // Short-lived 10-minute ticket
    const nowIso = new Date(nowMs).toISOString();

    await deps.db.run(
      `INSERT INTO upload_tickets (
        id, gift_id, object_key, media_type, expected_mime_type, max_byte_size, status, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'issued', ?, ?)`,
      [
        uploadId,
        gift.id,
        objectKey,
        req.mediaType,
        normalizedMime,
        req.mediaType === 'image' ? PRODUCT_LIMITS.MAX_IMAGE_BYTES : PRODUCT_LIMITS.MAX_AUDIO_BYTES,
        expiresAt,
        nowIso,
      ]
    );

    const uploadToken = await createSignedSessionToken(
      'gift',
      `upload:${uploadId}`,
      deps.config.ownerTokenPepper,
      600
    );

    return c.json(
      {
        uploadId,
        uploadUrl: `/api/v1/uploads/${encodeURIComponent(uploadId)}`,
        uploadToken,
        expiresAt,
        maxByteSize:
          req.mediaType === 'image' ? PRODUCT_LIMITS.MAX_IMAGE_BYTES : PRODUCT_LIMITS.MAX_AUDIO_BYTES,
      },
      201
    );
  });

  // Short-lived, single-object, single-method PUT upload endpoint (verifies signature, size & magic bytes)
  app.put('/api/v1/uploads/:uploadId', async (c) => {
    const uploadId = c.req.param('uploadId');
    const nowMs = getNowMs();
    const uploadToken = c.req.header('x-upload-token');

    if (!uploadToken) {
      return apiError(c, 401, 'UPLOAD_UNAUTHORIZED', 'Missing upload authorization token.');
    }
    const verified = await verifySignedSessionToken(uploadToken, deps.config.ownerTokenPepper);
    if (!verified || verified.publicId !== `upload:${uploadId}`) {
      return apiError(c, 401, 'UPLOAD_TOKEN_INVALID', 'Upload authorization is invalid or expired.');
    }

    const ticket = await deps.db.first<{
      id: string;
      gift_id: string;
      object_key: string;
      media_type: 'image' | 'audio';
      expected_mime_type: string;
      max_byte_size: number;
      status: string;
      expires_at: string;
    }>(`SELECT * FROM upload_tickets WHERE id = ?`, [uploadId]);

    if (!ticket) {
      return apiError(c, 404, 'UPLOAD_NOT_FOUND', 'Upload ticket not found.');
    }
    if (ticket.status !== 'issued') {
      return apiError(c, 409, 'UPLOAD_ALREADY_USED', 'This single-use upload link has already been used.');
    }
    if (nowMs >= Date.parse(ticket.expires_at)) {
      await deps.db.run(`UPDATE upload_tickets SET status = 'expired' WHERE id = ?`, [ticket.id]);
      return apiError(c, 401, 'UPLOAD_EXPIRED', 'Upload authorization expired.');
    }

    const rawBuf = await c.req.arrayBuffer();
    const bytes = new Uint8Array(rawBuf);

    if (bytes.byteLength === 0) {
      return apiError(c, 400, 'EMPTY_UPLOAD', 'Uploaded file is empty.');
    }
    if (bytes.byteLength > ticket.max_byte_size) {
      return apiError(c, 413, 'FILE_TOO_LARGE', 'File exceeds maximum allowed size.');
    }

    // Magic-byte binary inspection: strictly rejects SVG, HTML, scripts, executables, archives
    const sig = detectSafeMediaSignature(bytes, ticket.media_type);
    if (!sig.valid || !sig.detectedMime) {
      return apiError(c, 415, 'UNSAFE_FILE_REJECTED', sig.reason ?? 'File type not permitted.');
    }

    await deps.storage.put(ticket.object_key, bytes, sig.detectedMime);
    await deps.db.run(
      `UPDATE upload_tickets SET status = 'uploaded', expected_mime_type = ? WHERE id = ?`,
      [sig.detectedMime, ticket.id]
    );

    return c.json({ ok: true, uploadId: ticket.id, byteSize: bytes.byteLength, mimeType: sig.detectedMime });
  });

  app.post('/api/v1/owner/gifts/:publicId/uploads/:uploadId/complete', async (c) => {
    const publicId = c.req.param('publicId');
    const uploadId = c.req.param('uploadId');
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) {
      return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');
    }

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status IN ('draft','published')`,
      [publicId]
    );
    if (!gift) return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');

    const ticket = await deps.db.first<{
      id: string;
      gift_id: string;
      object_key: string;
      media_type: 'image' | 'audio';
      expected_mime_type: string;
      status: string;
    }>(`SELECT * FROM upload_tickets WHERE id = ? AND gift_id = ?`, [uploadId, gift.id]);

    if (!ticket) {
      return apiError(c, 404, 'UPLOAD_NOT_FOUND', 'Upload ticket not found for this delivery.');
    }
    if (ticket.status !== 'uploaded') {
      return apiError(c, 409, 'UPLOAD_NOT_READY', 'File upload has not completed yet.');
    }

    const head = await deps.storage.head(ticket.object_key);
    if (!head || head.size <= 0) {
      return apiError(c, 400, 'OBJECT_MISSING', 'Uploaded file could not be verified in private storage.');
    }

    let body: unknown = {};
    try {
      body = await c.req.json();
    } catch {
      body = {};
    }
    const parsed = UploadCompleteRequestSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', 'Invalid media metadata.');
    }

    const currentMax = await deps.db.first<{ max_order: number | null }>(
      `SELECT MAX(display_order) as max_order FROM gift_media WHERE gift_id = ?`,
      [gift.id]
    );
    const displayOrder = parsed.data.displayOrder ?? (currentMax?.max_order ?? -1) + 1;
    const mediaId = generateEntityId();
    const nowIso = new Date(getNowMs()).toISOString();

    await deps.db.run(
      `INSERT INTO gift_media (
        id, gift_id, object_key, media_type, mime_type, byte_size, duration_seconds, display_order, caption, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        mediaId,
        gift.id,
        ticket.object_key,
        ticket.media_type,
        head.contentType || ticket.expected_mime_type,
        head.size,
        parsed.data.durationSeconds ?? null,
        displayOrder,
        parsed.data.caption ?? '',
        nowIso,
      ]
    );
    await deps.db.run(`UPDATE upload_tickets SET status = 'completed' WHERE id = ?`, [ticket.id]);
    await recordAudit(gift.id, `added_${ticket.media_type}`);

    return c.json(
      {
        id: mediaId,
        type: ticket.media_type,
        mimeType: head.contentType || ticket.expected_mime_type,
        byteSize: head.size,
        durationSeconds: parsed.data.durationSeconds ?? null,
        displayOrder,
        caption: parsed.data.caption ?? '',
        url: `/api/v1/gifts/${encodeURIComponent(publicId)}/media/${encodeURIComponent(mediaId)}`,
      },
      201
    );
  });

  app.patch('/api/v1/owner/gifts/:publicId/media/reorder', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status IN ('draft','published')`,
      [publicId]
    );
    if (!gift) return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');

    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = ReorderMediaRequestSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', 'Invalid media order update');
    }

    for (const item of parsed.data.items) {
      if (item.caption !== undefined) {
        await deps.db.run(
          `UPDATE gift_media SET display_order = ?, caption = ? WHERE id = ? AND gift_id = ?`,
          [item.displayOrder, item.caption, item.id, gift.id]
        );
      } else {
        await deps.db.run(
          `UPDATE gift_media SET display_order = ? WHERE id = ? AND gift_id = ?`,
          [item.displayOrder, item.id, gift.id]
        );
      }
    }

    await recordAudit(gift.id, 'updated_media_order');
    return c.json({ ok: true });
  });

  app.delete('/api/v1/owner/gifts/:publicId/media/:mediaId', async (c) => {
    const publicId = c.req.param('publicId');
    const mediaId = c.req.param('mediaId');
    const session = await requireOwnerSession(c, 'gift', publicId);
    if (!session) return apiError(c, 401, 'UNAUTHORIZED', 'Owner authentication is required.');

    const gift = await deps.db.first<GiftRow>(
      `SELECT * FROM gifts WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!gift) return apiError(c, 404, 'GIFT_NOT_FOUND', 'Delivery not found.');

    const media = await deps.db.first<MediaRow>(
      `SELECT * FROM gift_media WHERE id = ? AND gift_id = ?`,
      [mediaId, gift.id]
    );
    if (!media) return apiError(c, 404, 'MEDIA_NOT_FOUND', 'Media item not found.');

    await deps.storage.delete(media.object_key);
    await deps.db.run(`DELETE FROM gift_media WHERE id = ? AND gift_id = ?`, [media.id, gift.id]);
    await recordAudit(gift.id, `removed_${media.media_type}`);

    return c.json({ ok: true, id: mediaId });
  });

  // =========================================================================
  // 6. PHASE 9: SECRET CHRISTMAS INBOX (WITH MODERATION & ABUSE CONTROLS)
  // =========================================================================
  app.post('/api/v1/inboxes', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`create_inbox:${ip}`, 15, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      c.header('Retry-After', String(rate.retryAfterSec));
      return apiError(c, 429, 'RATE_LIMITED', 'Too many inboxes created recently.');
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = CreateInboxRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid input');
    }
    const input = parsed.data;

    let unlockAtIso: string;
    try {
      unlockAtIso = resolveUnlockIso({
        unlockLocalDate: input.unlockLocalDate,
        unlockLocalTime: input.unlockLocalTime,
        unlockAtUtc: input.unlockAtUtc,
        timezone: input.timezone,
      });
    } catch (err) {
      return apiError(
        c,
        422,
        'INVALID_SCHEDULE',
        err instanceof Error ? err.message : 'Invalid schedule'
      );
    }

    const id = generateEntityId();
    const publicId = generatePublicId();
    const ownerSecret = generateOwnerSecret();
    const ownerSecretHash = await hashOwnerSecret(ownerSecret, deps.config.ownerTokenPepper);
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = computeGiftExpirationIso('published', unlockAtIso, nowMs);

    await deps.db.run(
      `INSERT INTO inboxes (
        id, public_id, owner_secret_hash, display_name, prompt_message, theme_id,
        allow_anonymous, accepting_contributions, status, unlock_at, timezone,
        created_at, updated_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'active', ?, ?, ?, ?, ?)`,
      [
        id,
        publicId,
        ownerSecretHash,
        input.displayName,
        input.promptMessage ?? 'Leave a Christmas note, memory, or little wish for me to open.',
        input.themeId,
        input.allowAnonymous ? 1 : 0,
        unlockAtIso,
        input.timezone,
        nowIso,
        nowIso,
        expiresAt,
      ]
    );

    const token = await createSignedSessionToken('inbox', publicId, deps.config.ownerTokenPepper, 7200);
    const isSecure = c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https';
    c.header('Set-Cookie', buildCookieString(INBOX_COOKIE_NAME, token, 7200, isSecure));

    return c.json(
      {
        publicId,
        ownerSecret,
        ownerSessionToken: token,
        unlockAt: unlockAtIso,
        timezone: input.timezone,
        expiresAt,
        contributionPath: `/inbox/${publicId}`,
        ownerPath: `/inbox/manage/${publicId}#${ownerSecret}`,
      },
      201
    );
  });

  app.get('/api/v1/inboxes/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!inbox) return apiError(c, 404, 'INBOX_NOT_FOUND', 'Christmas inbox not found.');
    if (inbox.status === 'expired' || nowMs >= Date.parse(inbox.expires_at)) {
      return apiError(c, 403, 'INBOX_EXPIRED', 'This Christmas inbox has expired.');
    }

    const countRow = await deps.db.first<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM inbox_contributions WHERE inbox_id = ? AND status = 'visible'`,
      [inbox.id]
    );

    return c.json({
      publicId: inbox.public_id,
      displayName: inbox.display_name,
      promptMessage: inbox.prompt_message,
      themeId: inbox.theme_id,
      allowAnonymous: inbox.allow_anonymous === 1,
      acceptingContributions: inbox.accepting_contributions === 1 && inbox.status === 'active',
      status: inbox.status,
      unlockAt: inbox.unlock_at,
      timezone: inbox.timezone,
      serverTime: new Date(nowMs).toISOString(),
      contributionCount: countRow?.cnt ?? 0,
    });
  });

  app.post('/api/v1/inboxes/:publicId/contributions', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`inbox_contrib:${ip}:${publicId}`, 10, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      c.header('Retry-After', String(rate.retryAfterSec));
      return apiError(c, 429, 'RATE_LIMITED', 'Please wait before sending another note to this inbox.');
    }

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status = 'active'`,
      [publicId]
    );
    if (!inbox || nowMs >= Date.parse(inbox.expires_at)) {
      return apiError(c, 404, 'INBOX_UNAVAILABLE', 'This inbox is not available.');
    }
    if (inbox.accepting_contributions !== 1) {
      return apiError(c, 403, 'CONTRIBUTIONS_CLOSED', 'This inbox is no longer accepting new letters.');
    }

    const countRow = await deps.db.first<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM inbox_contributions WHERE inbox_id = ? AND status != 'deleted'`,
      [inbox.id]
    );
    if ((countRow?.cnt ?? 0) >= PRODUCT_LIMITS.MAX_INBOX_CONTRIBUTIONS) {
      return apiError(c, 409, 'INBOX_FULL', 'This inbox has reached its maximum letter capacity.');
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = CreateContributionRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid message');
    }
    const input = parsed.data;

    if (input.isAnonymous && inbox.allow_anonymous !== 1) {
      return apiError(c, 422, 'ANONYMOUS_DISABLED', 'This inbox requires signed letters.');
    }
    if (!input.isAnonymous && !input.senderName.trim()) {
      return apiError(c, 422, 'SENDER_NAME_REQUIRED', 'Please enter your name or choose anonymous.');
    }

    const contribId = generateEntityId();
    const nowIso = new Date(nowMs).toISOString();

    await deps.db.run(
      `INSERT INTO inbox_contributions (
        id, inbox_id, sender_name, is_anonymous, message_body, paper_style, stamp_id,
        virtual_gift_json, photo_frame_style, photo_caption, song_json, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'visible', ?)`,
      [
        contribId,
        inbox.id,
        input.isAnonymous ? null : input.senderName.trim(),
        input.isAnonymous ? 1 : 0,
        input.messageBody,
        input.paperStyle,
        input.stampId,
        input.virtualGift ? JSON.stringify(input.virtualGift) : null,
        input.photoFrameStyle ?? 'classic',
        input.photoCaption ?? '',
        input.attachedSong ? JSON.stringify(input.attachedSong) : null,
        nowIso,
      ]
    );

    const photoUploadToken = await createSignedSessionToken(
      'gift',
      `contrib_photo:${contribId}`,
      deps.config.ownerTokenPepper,
      300
    );

    return c.json({ ok: true, id: contribId, createdAt: nowIso, photoUploadToken }, 201);
  });

  app.put('/api/v1/inboxes/:publicId/contributions/:contribId/photo', async (c) => {
    const publicId = c.req.param('publicId');
    const contribId = c.req.param('contribId');
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`inbox_photo:${ip}:${publicId}`, 15, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many photo uploads recently.');
    }

    const uploadToken = c.req.header('x-upload-token');
    if (!uploadToken) {
      return apiError(c, 401, 'UPLOAD_UNAUTHORIZED', 'Missing photo upload authorization.');
    }
    const verified = await verifySignedSessionToken(uploadToken, deps.config.ownerTokenPepper);
    if (!verified || verified.publicId !== `contrib_photo:${contribId}`) {
      return apiError(c, 401, 'UPLOAD_TOKEN_INVALID', 'Photo upload authorization is invalid or expired.');
    }

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status = 'active'`,
      [publicId]
    );
    if (!inbox || inbox.accepting_contributions !== 1 || nowMs >= Date.parse(inbox.expires_at)) {
      return apiError(c, 404, 'INBOX_UNAVAILABLE', 'This inbox is not accepting uploads.');
    }

    const contrib = await deps.db.first<ContributionRow>(
      `SELECT * FROM inbox_contributions WHERE id = ? AND inbox_id = ? AND status != 'deleted'`,
      [contribId, inbox.id]
    );
    if (!contrib) {
      return apiError(c, 404, 'CONTRIBUTION_NOT_FOUND', 'Contribution not found.');
    }
    if (contrib.media_object_key) {
      return apiError(c, 409, 'PHOTO_ALREADY_UPLOADED', 'A photo is already attached to this box.');
    }

    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength === 0) {
      return apiError(c, 400, 'EMPTY_UPLOAD', 'Uploaded image is empty.');
    }
    if (bytes.byteLength > PRODUCT_LIMITS.MAX_IMAGE_BYTES) {
      return apiError(c, 413, 'FILE_TOO_LARGE', 'Photo exceeds the 5 MB size limit.');
    }

    const sig = detectSafeMediaSignature(bytes, 'image');
    if (!sig.valid || !sig.detectedMime) {
      return apiError(c, 415, 'UNSAFE_FILE_REJECTED', sig.reason ?? 'Only JPEG, PNG, and WebP photos are allowed.');
    }

    const ext = sig.detectedMime === 'image/png' ? 'png' : sig.detectedMime === 'image/webp' ? 'webp' : 'jpg';
    const objectKey = `inboxes/${inbox.id}/${contribId}/photo.${ext}`;
    await deps.storage.put(objectKey, bytes, sig.detectedMime);

    await deps.db.run(
      `UPDATE inbox_contributions
       SET media_object_key = ?, media_mime_type = ?, media_type = 'image', media_byte_size = ?
       WHERE id = ? AND inbox_id = ?`,
      [objectKey, sig.detectedMime, bytes.byteLength, contribId, inbox.id]
    );

    return c.json({ ok: true, id: contribId, mimeType: sig.detectedMime, byteSize: bytes.byteLength }, 200);
  });

  app.post('/api/v1/inbox-owner/session', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`inbox_auth:${ip}`, 20, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many login attempts.');
    }

    let body: { publicId?: string; ownerSecret?: string };
    try {
      body = (await c.req.json()) as { publicId?: string; ownerSecret?: string };
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }
    const publicId = body.publicId?.trim();
    const ownerSecret = body.ownerSecret?.trim();
    if (!publicId || !ownerSecret) {
      return apiError(c, 401, 'INVALID_CREDENTIALS', 'Inbox ID and owner secret are required.');
    }

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!inbox) return apiError(c, 401, 'INVALID_CREDENTIALS', 'Invalid inbox credentials.');

    const ok = await verifyOwnerSecret(ownerSecret, inbox.owner_secret_hash, deps.config.ownerTokenPepper);
    if (!ok) return apiError(c, 401, 'INVALID_CREDENTIALS', 'Invalid inbox credentials.');

    const token = await createSignedSessionToken('inbox', publicId, deps.config.ownerTokenPepper, 7200);
    const isSecure = c.req.url.startsWith('https://') || c.req.header('x-forwarded-proto') === 'https';
    c.header('Set-Cookie', buildCookieString(INBOX_COOKIE_NAME, token, 7200, isSecure));

    return c.json({ authenticated: true, publicId, ownerSessionToken: token });
  });

  app.get('/api/v1/inbox-owner/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'inbox', publicId);
    if (!session) return apiError(c, 401, 'UNAUTHORIZED', 'Inbox owner authentication required.');

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!inbox) return apiError(c, 404, 'INBOX_NOT_FOUND', 'Inbox not found.');

    const nowMs = getNowMs();
    const unlocked = isUnlockTimeReached(inbox.unlock_at, nowMs);
    const rows = await deps.db.all<ContributionRow>(
      `SELECT * FROM inbox_contributions WHERE inbox_id = ? AND status != 'deleted' ORDER BY created_at DESC`,
      [inbox.id]
    );

    return c.json({
      publicId: inbox.public_id,
      displayName: inbox.display_name,
      promptMessage: inbox.prompt_message,
      themeId: inbox.theme_id,
      allowAnonymous: inbox.allow_anonymous === 1,
      acceptingContributions: inbox.accepting_contributions === 1,
      status: inbox.status,
      unlockAt: inbox.unlock_at,
      timezone: inbox.timezone,
      serverTime: new Date(nowMs).toISOString(),
      isUnlocked: unlocked,
      expiresAt: inbox.expires_at,
      contributionCount: rows.length,
      // Respect inbox unlock time: before unlock, show sealed envelope summaries only
      contributions: rows.map((r) => ({
        id: r.id,
        senderName: r.is_anonymous === 1 ? 'Anonymous' : r.sender_name || 'A friend',
        isAnonymous: r.is_anonymous === 1,
        paperStyle: r.paper_style,
        stampId: r.stamp_id,
        status: r.status,
        createdAt: r.created_at,
        sealed: !unlocked,
        messageBody: unlocked ? r.message_body : null,
        virtualGift: unlocked && r.virtual_gift_json ? JSON.parse(r.virtual_gift_json) : null,
        photoUrl:
          unlocked && r.media_object_key
            ? `/api/v1/inbox-owner/${encodeURIComponent(inbox.public_id)}/contributions/${encodeURIComponent(r.id)}/photo`
            : null,
        photoFrameStyle: (r.photo_frame_style ?? 'classic') as PhotoFrameStyleId,
        photoCaption: unlocked ? r.photo_caption ?? '' : '',
        attachedSong: unlocked ? parseAttachedSongJson(r.song_json) : null,
      })),
    });
  });

  app.get('/api/v1/inbox-owner/:publicId/contributions/:contribId/photo', async (c) => {
    const publicId = c.req.param('publicId');
    const contribId = c.req.param('contribId');
    const session = await requireOwnerSession(c, 'inbox', publicId);
    if (!session) return apiError(c, 401, 'UNAUTHORIZED', 'Inbox owner authentication required.');

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!inbox) return apiError(c, 404, 'INBOX_NOT_FOUND', 'Inbox not found.');

    const nowMs = getNowMs();
    if (!isUnlockTimeReached(inbox.unlock_at, nowMs)) {
      return apiError(c, 423, 'INBOX_LOCKED', 'Secret box photos stay locked until the opening time.');
    }

    const contrib = await deps.db.first<ContributionRow>(
      `SELECT * FROM inbox_contributions WHERE id = ? AND inbox_id = ? AND status != 'deleted'`,
      [contribId, inbox.id]
    );
    if (!contrib || !contrib.media_object_key || !contrib.media_mime_type) {
      return apiError(c, 404, 'PHOTO_NOT_FOUND', 'Photo not found.');
    }

    const obj = await deps.storage.get(contrib.media_object_key);
    if (!obj) {
      return apiError(c, 404, 'MEDIA_OBJECT_MISSING', 'Stored photo object no longer exists.');
    }

    const headers = new Headers();
    headers.set('Content-Type', contrib.media_mime_type);
    headers.set('Content-Length', String(obj.size));
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Disposition', 'inline');
    return new Response(obj.body as unknown as BodyInit, { status: 200, headers });
  });

  app.patch('/api/v1/inbox-owner/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'inbox', publicId);
    if (!session) return apiError(c, 401, 'UNAUTHORIZED', 'Inbox owner authentication required.');

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!inbox) return apiError(c, 404, 'INBOX_NOT_FOUND', 'Inbox not found.');

    let body: { acceptingContributions?: boolean; allowAnonymous?: boolean; promptMessage?: string };
    try {
      body = (await c.req.json()) as {
        acceptingContributions?: boolean;
        allowAnonymous?: boolean;
        promptMessage?: string;
      };
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const nowIso = new Date(getNowMs()).toISOString();
    await deps.db.run(
      `UPDATE inboxes
       SET accepting_contributions = ?, allow_anonymous = ?, prompt_message = ?, updated_at = ?
       WHERE id = ?`,
      [
        body.acceptingContributions !== undefined
          ? body.acceptingContributions
            ? 1
            : 0
          : inbox.accepting_contributions,
        body.allowAnonymous !== undefined ? (body.allowAnonymous ? 1 : 0) : inbox.allow_anonymous,
        body.promptMessage?.trim().slice(0, 260) || inbox.prompt_message,
        nowIso,
        inbox.id,
      ]
    );

    return c.json({ ok: true });
  });

  app.delete('/api/v1/inbox-owner/:publicId/contributions/:contribId', async (c) => {
    const publicId = c.req.param('publicId');
    const contribId = c.req.param('contribId');
    const session = await requireOwnerSession(c, 'inbox', publicId);
    if (!session) return apiError(c, 401, 'UNAUTHORIZED', 'Inbox owner authentication required.');

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ? AND status != 'deleted'`,
      [publicId]
    );
    if (!inbox) return apiError(c, 404, 'INBOX_NOT_FOUND', 'Inbox not found.');

    const contrib = await deps.db.first<ContributionRow>(
      `SELECT * FROM inbox_contributions WHERE id = ? AND inbox_id = ?`,
      [contribId, inbox.id]
    );
    if (!contrib) return apiError(c, 404, 'CONTRIBUTION_NOT_FOUND', 'Contribution not found.');
    if (contrib.media_object_key) {
      await deps.storage.delete(contrib.media_object_key);
    }

    await deps.db.run(`DELETE FROM inbox_contributions WHERE id = ? AND inbox_id = ?`, [
      contribId,
      inbox.id,
    ]);
    return c.json({ ok: true, id: contribId });
  });

  app.delete('/api/v1/inbox-owner/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const session = await requireOwnerSession(c, 'inbox', publicId);
    if (!session) return apiError(c, 401, 'UNAUTHORIZED', 'Inbox owner authentication required.');

    const inbox = await deps.db.first<InboxRow>(
      `SELECT * FROM inboxes WHERE public_id = ?`,
      [publicId]
    );
    if (!inbox || inbox.status === 'deleted') {
      return c.json({ ok: true, status: 'deleted' });
    }

    const mediaRows = await deps.db.all<{ media_object_key: string | null }>(
      `SELECT media_object_key FROM inbox_contributions WHERE inbox_id = ? AND media_object_key IS NOT NULL`,
      [inbox.id]
    );
    for (const r of mediaRows) {
      if (r.media_object_key) await deps.storage.delete(r.media_object_key);
    }

    await deps.db.run(`DELETE FROM inbox_contributions WHERE inbox_id = ?`, [inbox.id]);
    await deps.db.run(
      `UPDATE inboxes SET status = 'deleted', accepting_contributions = 0, updated_at = ? WHERE id = ?`,
      [new Date(getNowMs()).toISOString(), inbox.id]
    );
    return c.json({ ok: true, status: 'deleted' });
  });

  // =========================================================================
  // 7. ABUSE REPORTING
  // =========================================================================
  app.post('/api/v1/abuse-reports', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`abuse:${ip}`, 10, 60 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many reports submitted recently.');
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = AbuseReportRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid report');
    }

    const reportId = generateEntityId();
    const nowIso = new Date(nowMs).toISOString();
    await deps.db.run(
      `INSERT INTO abuse_reports (id, target_type, target_public_id, reason, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        reportId,
        parsed.data.targetType,
        parsed.data.targetPublicId,
        parsed.data.reason,
        parsed.data.details || null,
        nowIso,
      ]
    );

    return c.json({ ok: true, reportId, receivedAt: nowIso }, 201);
  });

  // =========================================================================
  // 8. COLLABORATIVE 3D CHRISTMAS TREE ROOMS (Cloudflare D1 + Workers)
  // =========================================================================
  interface RoomRow {
    id: string;
    public_id: string;
    owner_secret_hash: string;
    title: string;
    host_name: string;
    theme: RoomTheme;
    unlock_at: string;
    timezone: string;
    status: string;
    created_at: string;
    updated_at: string;
    expires_at: string;
  }

  interface RoomGiftRow {
    id: string;
    room_id: string;
    recipient_name: string;
    sender_name: string;
    gift_item_id: GiftItemId;
    gift_reason: string;
    gift_card_design: GiftCardDesignId;
    message: string;
    box_color: string;
    ribbon_color: DecorationConfig['ribbonColor'];
    pos_x: number;
    pos_z: number;
    rotation_y: number;
    photo_object_key?: string | null;
    photo_mime_type?: string | null;
    photo_frame_style?: PhotoFrameStyleId | null;
    photo_caption?: string | null;
    song_json?: string | null;
    status: string;
    created_at: string;
  }

  const MAX_GIFTS_PER_ROOM = 40;

  app.post('/api/v1/rooms', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`create_room:${ip}`, 20, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many rooms created recently. Please try again soon.');
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = CreateRoomRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid room payload');
    }

    const input = parsed.data;
    let unlockAtIso: string;
    if (input.openImmediately) {
      unlockAtIso = new Date(nowMs - 1000).toISOString();
    } else {
      try {
        unlockAtIso = resolveUnlockIso({
          unlockLocalDate: input.unlockLocalDate,
          unlockLocalTime: input.unlockLocalTime,
          unlockAtUtc: input.unlockAtUtc,
          timezone: input.timezone,
        });
      } catch (err) {
        return apiError(c, 422, 'INVALID_SCHEDULE', err instanceof Error ? err.message : 'Invalid unlock time');
      }
    }

    const id = generateEntityId();
    const publicId = generatePublicId();
    const ownerSecret = generateOwnerSecret();
    const secretHash = await hashOwnerSecret(ownerSecret, deps.config.ownerTokenPepper);
    const nowIso = new Date(nowMs).toISOString();
    const expiresAt = computeGiftExpirationIso('published', unlockAtIso, nowMs);

    await deps.db.run(
      `INSERT INTO rooms (
        id, public_id, owner_secret_hash, title, host_name, theme,
        unlock_at, timezone, status, created_at, updated_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
      [
        id,
        publicId,
        secretHash,
        input.title,
        input.hostName,
        input.theme,
        unlockAtIso,
        input.timezone,
        nowIso,
        nowIso,
        expiresAt,
      ]
    );

    return c.json(
      {
        publicId,
        title: input.title,
        hostName: input.hostName,
        theme: input.theme,
        unlockAt: unlockAtIso,
        timezone: input.timezone,
        roomPath: `/room/${publicId}`,
        ownerSecret,
      },
      201
    );
  });

  app.get('/api/v1/rooms/:publicId', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const nowIso = new Date(nowMs).toISOString();

    const room = await deps.db.first<RoomRow>(
      `SELECT * FROM rooms WHERE public_id = ? AND status = 'active'`,
      [publicId]
    );
    if (!room) {
      return apiError(c, 404, 'ROOM_NOT_FOUND', 'We could not find a Christmas Tree Room at this link.');
    }

    const unlocked = isUnlockTimeReached(room.unlock_at, nowMs);
    const giftRows = await deps.db.all<RoomGiftRow>(
      `SELECT * FROM room_gifts WHERE room_id = ? AND status = 'active' ORDER BY created_at ASC`,
      [room.id]
    );

    // Server-enforced time-lock: before unlock_at, withhold giftItemId, giftReason, and message!
    const gifts: RoomGiftItem[] = giftRows.map((g) => ({
      id: g.id,
      recipientName: g.recipient_name,
      senderName: g.sender_name,
      giftCardDesign: g.gift_card_design,
      boxColor: g.box_color,
      ribbonColor: g.ribbon_color,
      posX: g.pos_x,
      posZ: g.pos_z,
      rotationY: g.rotation_y,
      createdAt: g.created_at,
      isUnlocked: unlocked,
      ...(unlocked
        ? {
            giftItemId: g.gift_item_id,
            giftReason: g.gift_reason,
            message: g.message,
            photoUrl: g.photo_object_key
              ? `/api/v1/rooms/${encodeURIComponent(room.public_id)}/gifts/${encodeURIComponent(g.id)}/photo`
              : null,
            photoFrameStyle: (g.photo_frame_style ?? 'classic') as PhotoFrameStyleId,
            photoCaption: g.photo_caption ?? '',
            attachedSong: parseAttachedSongJson(g.song_json),
          }
        : {}),
    }));

    const view: RoomView = {
      publicId: room.public_id,
      title: room.title,
      hostName: room.host_name,
      theme: room.theme,
      unlockAt: room.unlock_at,
      serverTime: nowIso,
      timezone: room.timezone,
      isUnlocked: unlocked,
      maxGifts: MAX_GIFTS_PER_ROOM,
      gifts,
    };

    return c.json(view, 200);
  });

  app.post('/api/v1/rooms/:publicId/gifts', async (c) => {
    const publicId = c.req.param('publicId');
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`room_gift:${publicId}:${ip}`, 20, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many gift boxes placed recently. Please wait a moment.');
    }

    const room = await deps.db.first<RoomRow>(
      `SELECT * FROM rooms WHERE public_id = ? AND status = 'active'`,
      [publicId]
    );
    if (!room) {
      return apiError(c, 404, 'ROOM_NOT_FOUND', 'Christmas Tree Room not found.');
    }

    const countRow = await deps.db.first<{ cnt: number }>(
      `SELECT COUNT(*) as cnt FROM room_gifts WHERE room_id = ? AND status = 'active'`,
      [room.id]
    );
    if ((countRow?.cnt ?? 0) >= MAX_GIFTS_PER_ROOM) {
      return apiError(c, 409, 'ROOM_FULL', `This tree room already has the maximum of ${MAX_GIFTS_PER_ROOM} gift boxes.`);
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = AddRoomGiftRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid gift box payload');
    }

    const input = parsed.data;
    const clamped = clampRoomGiftPosition(input.posX, input.posZ);
    const id = generateEntityId();
    const nowIso = new Date(nowMs).toISOString();

    await deps.db.run(
      `INSERT INTO room_gifts (
        id, room_id, recipient_name, sender_name, gift_item_id, gift_reason,
        gift_card_design, message, box_color, ribbon_color,
        pos_x, pos_z, rotation_y, photo_frame_style, photo_caption, song_json, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      [
        id,
        room.id,
        input.recipientName,
        input.senderName,
        input.giftItemId,
        input.giftReason,
        input.giftCardDesign,
        input.message,
        input.boxColor,
        input.ribbonColor,
        clamped.x,
        clamped.z,
        Math.round(input.rotationY * 100) / 100,
        input.photoFrameStyle ?? 'classic',
        input.photoCaption ?? '',
        input.attachedSong ? JSON.stringify(input.attachedSong) : null,
        nowIso,
      ]
    );

    const photoUploadToken = await createSignedSessionToken(
      'gift',
      `room_photo:${id}`,
      deps.config.ownerTokenPepper,
      300
    );

    const unlocked = isUnlockTimeReached(room.unlock_at, nowMs);
    const created: RoomGiftItem = {
      id,
      recipientName: input.recipientName,
      senderName: input.senderName,
      giftCardDesign: input.giftCardDesign,
      boxColor: input.boxColor,
      ribbonColor: input.ribbonColor,
      posX: clamped.x,
      posZ: clamped.z,
      rotationY: Math.round(input.rotationY * 100) / 100,
      createdAt: nowIso,
      isUnlocked: unlocked,
      photoUploadToken,
      ...(unlocked
        ? {
            giftItemId: input.giftItemId,
            giftReason: input.giftReason,
            message: input.message,
            photoUrl: null,
            photoFrameStyle: (input.photoFrameStyle ?? 'classic') as PhotoFrameStyleId,
            photoCaption: input.photoCaption ?? '',
            attachedSong: input.attachedSong ?? null,
          }
        : {}),
    };

    return c.json(created, 201);
  });

  app.put('/api/v1/rooms/:publicId/gifts/:giftId/photo', async (c) => {
    const publicId = c.req.param('publicId');
    const giftId = c.req.param('giftId');
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`room_photo:${ip}:${publicId}`, 20, 15 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many photo uploads recently.');
    }

    const uploadToken = c.req.header('x-upload-token');
    if (!uploadToken) {
      return apiError(c, 401, 'UPLOAD_UNAUTHORIZED', 'Missing photo upload authorization.');
    }
    const verified = await verifySignedSessionToken(uploadToken, deps.config.ownerTokenPepper);
    if (!verified || verified.publicId !== `room_photo:${giftId}`) {
      return apiError(c, 401, 'UPLOAD_TOKEN_INVALID', 'Photo upload authorization is invalid or expired.');
    }

    const room = await deps.db.first<RoomRow>(
      `SELECT * FROM rooms WHERE public_id = ? AND status = 'active'`,
      [publicId]
    );
    if (!room) {
      return apiError(c, 404, 'ROOM_NOT_FOUND', 'Christmas Tree Room not found.');
    }

    const existing = await deps.db.first<RoomGiftRow>(
      `SELECT * FROM room_gifts WHERE id = ? AND room_id = ? AND status = 'active'`,
      [giftId, room.id]
    );
    if (!existing) {
      return apiError(c, 404, 'ROOM_GIFT_NOT_FOUND', 'Gift box not found in this room.');
    }
    if (existing.photo_object_key) {
      return apiError(c, 409, 'PHOTO_ALREADY_UPLOADED', 'This gift box already has a photo.');
    }

    const bytes = new Uint8Array(await c.req.arrayBuffer());
    if (bytes.byteLength === 0) {
      return apiError(c, 400, 'EMPTY_UPLOAD', 'Uploaded image is empty.');
    }
    if (bytes.byteLength > PRODUCT_LIMITS.MAX_IMAGE_BYTES) {
      return apiError(c, 413, 'FILE_TOO_LARGE', 'Photo exceeds the 5 MB size limit.');
    }

    const sig = detectSafeMediaSignature(bytes, 'image');
    if (!sig.valid || !sig.detectedMime) {
      return apiError(c, 415, 'UNSAFE_FILE_REJECTED', sig.reason ?? 'Only JPEG, PNG, and WebP photos are allowed.');
    }

    const ext = sig.detectedMime === 'image/png' ? 'png' : sig.detectedMime === 'image/webp' ? 'webp' : 'jpg';
    const objectKey = `rooms/${room.id}/${giftId}/photo.${ext}`;
    await deps.storage.put(objectKey, bytes, sig.detectedMime);

    await deps.db.run(
      `UPDATE room_gifts SET photo_object_key = ?, photo_mime_type = ? WHERE id = ? AND room_id = ?`,
      [objectKey, sig.detectedMime, giftId, room.id]
    );

    const unlocked = isUnlockTimeReached(room.unlock_at, nowMs);
    return c.json(
      {
        ok: true,
        id: giftId,
        photoUrl: unlocked
          ? `/api/v1/rooms/${encodeURIComponent(room.public_id)}/gifts/${encodeURIComponent(giftId)}/photo`
          : null,
      },
      200
    );
  });

  app.get('/api/v1/rooms/:publicId/gifts/:giftId/photo', async (c) => {
    const publicId = c.req.param('publicId');
    const giftId = c.req.param('giftId');
    const nowMs = getNowMs();

    const room = await deps.db.first<RoomRow>(
      `SELECT * FROM rooms WHERE public_id = ? AND status = 'active'`,
      [publicId]
    );
    if (!room) {
      return apiError(c, 404, 'ROOM_NOT_FOUND', 'Christmas Tree Room not found.');
    }
    if (!isUnlockTimeReached(room.unlock_at, nowMs)) {
      return apiError(c, 423, 'ROOM_LOCKED', 'Gift box photos remain sealed until the room opens.');
    }

    const gift = await deps.db.first<RoomGiftRow>(
      `SELECT * FROM room_gifts WHERE id = ? AND room_id = ? AND status = 'active'`,
      [giftId, room.id]
    );
    if (!gift || !gift.photo_object_key || !gift.photo_mime_type) {
      return apiError(c, 404, 'PHOTO_NOT_FOUND', 'No photo attached to this gift box.');
    }

    const obj = await deps.storage.get(gift.photo_object_key);
    if (!obj) {
      return apiError(c, 404, 'MEDIA_OBJECT_MISSING', 'Stored photo object no longer exists.');
    }

    const headers = new Headers();
    headers.set('Content-Type', gift.photo_mime_type);
    headers.set('Content-Length', String(obj.size));
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set('Content-Disposition', 'inline');
    return new Response(obj.body as unknown as BodyInit, { status: 200, headers });
  });

  app.patch('/api/v1/rooms/:publicId/gifts/:giftId/position', async (c) => {
    const publicId = c.req.param('publicId');
    const giftId = c.req.param('giftId');

    const room = await deps.db.first<RoomRow>(
      `SELECT * FROM rooms WHERE public_id = ? AND status = 'active'`,
      [publicId]
    );
    if (!room) {
      return apiError(c, 404, 'ROOM_NOT_FOUND', 'Christmas Tree Room not found.');
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return apiError(c, 400, 'MALFORMED_JSON', 'Invalid JSON body');
    }

    const parsed = UpdateRoomGiftPositionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return apiError(c, 422, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid coordinates');
    }

    const existing = await deps.db.first<RoomGiftRow>(
      `SELECT * FROM room_gifts WHERE id = ? AND room_id = ? AND status = 'active'`,
      [giftId, room.id]
    );
    if (!existing) {
      return apiError(c, 404, 'ROOM_GIFT_NOT_FOUND', 'Gift box not found in this room.');
    }

    const clamped = clampRoomGiftPosition(parsed.data.posX, parsed.data.posZ);
    const rot = parsed.data.rotationY !== undefined ? Math.round(parsed.data.rotationY * 100) / 100 : existing.rotation_y;

    await deps.db.run(
      `UPDATE room_gifts SET pos_x = ?, pos_z = ?, rotation_y = ? WHERE id = ? AND room_id = ?`,
      [clamped.x, clamped.z, rot, giftId, room.id]
    );

    return c.json({ ok: true, id: giftId, posX: clamped.x, posZ: clamped.z, rotationY: rot }, 200);
  });

  // =========================================================================
  // 9. BACKGROUND MUSIC & GIFT SONG PROXY (DEEZER + APPLE MUSIC PH RSS)
  // =========================================================================
  app.get('/api/v1/music/catalog', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`music_catalog:${ip}`, 60, 5 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many music requests. Please wait a moment.');
    }

    const rawTab = (c.req.query('tab') || 'for-you').trim().toLowerCase();
    if (!(MUSIC_CATALOG_TABS as readonly string[]).includes(rawTab)) {
      return apiError(c, 400, 'INVALID_TAB', 'Tab must be for-you, pasko, memes, or trending.');
    }

    const tracks = await getMusicCatalogTab(rawTab as MusicCatalogTab);
    return c.json({ tab: rawTab, tracks }, 200);
  });

  app.get('/api/v1/music/search', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`music_search:${ip}`, 45, 5 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many search requests. Please wait a moment.');
    }

    const rawQuery = c.req.query('q') || '';
    const query = validateSearchQuery(rawQuery);
    if (!query) {
      return apiError(c, 400, 'INVALID_QUERY', 'Search query must be between 1 and 80 characters.');
    }

    const tracks = await searchMusicTracks(query, 15);
    return c.json({ query, tracks }, 200);
  });

  app.get('/api/v1/music/resolve', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`music_resolve:${ip}`, 60, 5 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many song preview requests. Please wait.');
    }

    const rawId = c.req.query('trackId') || '';
    const rawSource = c.req.query('source') === 'itunes' ? 'itunes' : 'deezer';
    const rawTitle = (c.req.query('title') || '').trim().slice(0, 120);
    const rawArtist = (c.req.query('artist') || '').trim().slice(0, 100);

    if (rawId && !validateTrackId(rawId)) {
      return apiError(c, 400, 'INVALID_TRACK_ID', 'Track ID must be numeric.');
    }
    if (!rawId && !rawTitle) {
      return apiError(c, 400, 'MISSING_TRACK_PARAMS', 'Provide a trackId or title to resolve a preview.');
    }

    const resolved = await resolveFreshPreview({
      trackId: rawId || undefined,
      source: rawSource,
      title: rawTitle || undefined,
      artist: rawArtist || undefined,
    });
    if (!resolved) {
      return apiError(c, 404, 'PREVIEW_UNAVAILABLE', 'No 30-second preview is available for this track right now.');
    }

    return c.json(resolved, 200);
  });

  app.get('/api/v1/music/preview/:trackId', async (c) => {
    const nowMs = getNowMs();
    const ip = getClientIp(c);
    const rate = limiter.check(`music_preview:${ip}`, 60, 5 * 60_000, nowMs);
    if (!rate.allowed) {
      return apiError(c, 429, 'RATE_LIMITED', 'Too many song preview requests. Please wait.');
    }

    const rawId = c.req.param('trackId') || '';
    const safeId = validateTrackId(rawId);
    if (!safeId) {
      return apiError(c, 400, 'INVALID_TRACK_ID', 'Track ID must be numeric.');
    }

    const source = c.req.query('source') === 'itunes' ? 'itunes' : 'deezer';
    const title = (c.req.query('title') || '').trim().slice(0, 120);
    const artist = (c.req.query('artist') || '').trim().slice(0, 100);

    const resolved = await resolveFreshPreview({
      trackId: safeId,
      source,
      title: title || undefined,
      artist: artist || undefined,
    });
    if (!resolved) {
      return apiError(c, 404, 'PREVIEW_UNAVAILABLE', 'No 30-second preview is available for this track right now.');
    }

    return c.json(resolved, 200);
  });

  return app;
}

