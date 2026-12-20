import type {
  AttachedSong,
  DecorationConfig,
  DeliveryStyle,
  GiftMediaItem,
  MusicCatalogTab,
  MusicTrackItem,
  OwnerGiftView,
  RoomGiftItem,
  RoomView,
  SafeGiftMetadata,
  ThemeId,
  UnlockedGiftContent,
  VirtualGift,
} from '../../shared/types';
import type { GiftCardDesignId, GiftItemId, PhotoFrameStyleId, RoomTheme } from '../../shared/giftCatalog';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly requestId?: string,
    public readonly extra?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// In-memory owner session tokens (never persisted in localStorage/sessionStorage for security)
const memoryGiftTokens = new Map<string, string>();
const memoryInboxTokens = new Map<string, string>();

export function setInMemoryGiftToken(publicId: string, token: string) {
  memoryGiftTokens.set(publicId, token);
}
export function getInMemoryGiftToken(publicId: string): string | undefined {
  return memoryGiftTokens.get(publicId);
}
export function clearInMemoryGiftToken(publicId: string) {
  memoryGiftTokens.delete(publicId);
}

export function setInMemoryInboxToken(publicId: string, token: string) {
  memoryInboxTokens.set(publicId, token);
}
export function getInMemoryInboxToken(publicId: string): string | undefined {
  return memoryInboxTokens.get(publicId);
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  bearerToken?: string
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'ChristmasPostOffice');
  if (bearerToken) {
    headers.set('Authorization', `Bearer ${bearerToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    const errObj = (data.error ?? {}) as Record<string, unknown>;
    throw new ApiError(
      typeof errObj.message === 'string' ? errObj.message : `Request failed (${res.status})`,
      res.status,
      typeof errObj.code === 'string' ? errObj.code : 'REQUEST_FAILED',
      typeof errObj.requestId === 'string' ? errObj.requestId : undefined,
      errObj
    );
  }

  return data as T;
}

export async function fetchHealth() {
  return requestJson<{
    status: string;
    serverTime: string;
    turnstileSiteKey: string | null;
  }>('/api/v1/health');
}

export interface CreateGiftResponse {
  publicId: string;
  status: 'draft' | 'published';
  unlockAt: string;
  timezone: string;
  expiresAt: string;
  ownerSecret: string;
  ownerSessionToken: string;
  recipientPath: string;
  ownerPath: string;
}

export async function createGift(
  payload: {
    recipientName: string;
    senderName: string;
    dedication?: string;
    deliveryStyle: DeliveryStyle;
    themeId: ThemeId;
    decoration?: DecorationConfig;
    letterContent: string;
    virtualGifts?: VirtualGift[];
    unlockLocalDate?: string;
    unlockLocalTime?: string;
    unlockAtUtc?: string;
    timezone: string;
    publishNow?: boolean;
    turnstileToken?: string;
  },
  idempotencyKey?: string
): Promise<CreateGiftResponse> {
  const headers: Record<string, string> = {};
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const res = await requestJson<CreateGiftResponse>('/api/v1/gifts', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  setInMemoryGiftToken(res.publicId, res.ownerSessionToken);
  return res;
}

export async function fetchRecipientMetadata(publicId: string): Promise<SafeGiftMetadata> {
  return requestJson<SafeGiftMetadata>(`/api/v1/gifts/${encodeURIComponent(publicId)}`);
}

export async function fetchRecipientContent(publicId: string): Promise<UnlockedGiftContent> {
  return requestJson<UnlockedGiftContent>(`/api/v1/gifts/${encodeURIComponent(publicId)}/content`);
}

export async function recordGiftOpen(publicId: string): Promise<void> {
  await requestJson(`/api/v1/gifts/${encodeURIComponent(publicId)}/open`, { method: 'POST' });
}

export async function createOwnerSession(publicId: string, ownerSecret: string) {
  const res = await requestJson<{
    authenticated: boolean;
    publicId: string;
    ownerSessionToken: string;
  }>('/api/v1/owner/session', {
    method: 'POST',
    body: JSON.stringify({ publicId, ownerSecret }),
  });
  setInMemoryGiftToken(publicId, res.ownerSessionToken);
  return res;
}

export async function fetchOwnerGift(publicId: string): Promise<OwnerGiftView> {
  return requestJson<OwnerGiftView>(
    `/api/v1/owner/gifts/${encodeURIComponent(publicId)}`,
    {},
    getInMemoryGiftToken(publicId)
  );
}

export async function updateOwnerGift(
  publicId: string,
  patch: Record<string, unknown>
): Promise<{ ok: boolean; version: number; unlockAt: string; timezone: string }> {
  return requestJson(
    `/api/v1/owner/gifts/${encodeURIComponent(publicId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
    getInMemoryGiftToken(publicId)
  );
}

export async function publishGift(publicId: string) {
  return requestJson<{ ok: boolean; status: string; recipientPath: string; unlockAt: string }>(
    `/api/v1/gifts/${encodeURIComponent(publicId)}/publish`,
    { method: 'POST' },
    getInMemoryGiftToken(publicId)
  );
}

export async function revokeGift(publicId: string) {
  return requestJson<{ ok: boolean; status: string }>(
    `/api/v1/gifts/${encodeURIComponent(publicId)}/revoke`,
    { method: 'POST' },
    getInMemoryGiftToken(publicId)
  );
}

export async function deleteGift(publicId: string) {
  const res = await requestJson<{ ok: boolean; status: string }>(
    `/api/v1/gifts/${encodeURIComponent(publicId)}`,
    { method: 'DELETE' },
    getInMemoryGiftToken(publicId)
  );
  clearInMemoryGiftToken(publicId);
  return res;
}

export async function uploadGiftMedia(
  publicId: string,
  file: Blob,
  mediaType: 'image' | 'audio',
  options: {
    mimeType: string;
    caption?: string;
    durationSeconds?: number;
    onProgress?: (pct: number) => void;
  }
): Promise<GiftMediaItem> {
  const token = getInMemoryGiftToken(publicId);
  options.onProgress?.(10);

  // Step 1: Authorize single-object upload ticket
  const ticket = await requestJson<{
    uploadId: string;
    uploadUrl: string;
    uploadToken: string;
  }>(
    `/api/v1/owner/gifts/${encodeURIComponent(publicId)}/uploads`,
    {
      method: 'POST',
      body: JSON.stringify({
        mediaType,
        mimeType: options.mimeType,
        byteSize: file.size,
        caption: options.caption ?? '',
        durationSeconds: options.durationSeconds,
      }),
    },
    token
  );
  options.onProgress?.(35);

  // Step 2: Single-object PUT directly to authorized upload target with progress tracking
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', ticket.uploadUrl, true);
    xhr.setRequestHeader('X-Upload-Token', ticket.uploadToken);
    xhr.setRequestHeader('Content-Type', options.mimeType);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        const pct = 35 + Math.round((ev.loaded / ev.total) * 45);
        options.onProgress?.(pct);
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText);
          reject(new ApiError(parsed?.error?.message || 'Upload rejected', xhr.status, parsed?.error?.code || 'UPLOAD_FAILED'));
        } catch {
          reject(new ApiError('Upload failed', xhr.status, 'UPLOAD_FAILED'));
        }
      }
    };
    xhr.onerror = () => reject(new ApiError('Network error during upload', 0, 'NETWORK_ERROR'));
    xhr.send(file);
  });

  options.onProgress?.(85);

  // Step 3: Finalize upload & create D1 media row
  const mediaItem = await requestJson<GiftMediaItem>(
    `/api/v1/owner/gifts/${encodeURIComponent(publicId)}/uploads/${encodeURIComponent(ticket.uploadId)}/complete`,
    {
      method: 'POST',
      body: JSON.stringify({
        caption: options.caption ?? '',
        durationSeconds: options.durationSeconds,
      }),
    },
    token
  );
  options.onProgress?.(100);
  return mediaItem;
}

export async function reorderGiftMedia(
  publicId: string,
  items: Array<{ id: string; displayOrder: number; caption?: string }>
) {
  return requestJson(
    `/api/v1/owner/gifts/${encodeURIComponent(publicId)}/media/reorder`,
    {
      method: 'PATCH',
      body: JSON.stringify({ items }),
    },
    getInMemoryGiftToken(publicId)
  );
}

export async function deleteGiftMedia(publicId: string, mediaId: string) {
  return requestJson(
    `/api/v1/owner/gifts/${encodeURIComponent(publicId)}/media/${encodeURIComponent(mediaId)}`,
    { method: 'DELETE' },
    getInMemoryGiftToken(publicId)
  );
}

// =========================================================================
// SECRET CHRISTMAS INBOX API
// =========================================================================
export interface CreateInboxResponse {
  publicId: string;
  ownerSecret: string;
  ownerSessionToken: string;
  unlockAt: string;
  timezone: string;
  expiresAt: string;
  contributionPath: string;
  ownerPath: string;
}

export async function createInbox(payload: {
  displayName: string;
  promptMessage?: string;
  themeId: ThemeId;
  allowAnonymous: boolean;
  unlockLocalDate?: string;
  unlockLocalTime?: string;
  unlockAtUtc?: string;
  timezone: string;
}): Promise<CreateInboxResponse> {
  const res = await requestJson<CreateInboxResponse>('/api/v1/inboxes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setInMemoryInboxToken(res.publicId, res.ownerSessionToken);
  return res;
}

export interface PublicInboxView {
  publicId: string;
  displayName: string;
  promptMessage: string;
  themeId: ThemeId;
  allowAnonymous: boolean;
  acceptingContributions: boolean;
  status: string;
  unlockAt: string;
  timezone: string;
  serverTime: string;
  contributionCount: number;
}

export async function fetchPublicInbox(publicId: string): Promise<PublicInboxView> {
  return requestJson<PublicInboxView>(`/api/v1/inboxes/${encodeURIComponent(publicId)}`);
}

export async function submitInboxContribution(
  publicId: string,
  payload: {
    senderName?: string;
    isAnonymous: boolean;
    messageBody: string;
    paperStyle: string;
    stampId: string;
    virtualGift?: VirtualGift;
    photoFrameStyle?: PhotoFrameStyleId;
    photoCaption?: string;
    attachedSong?: AttachedSong | null;
  }
) {
  return requestJson<{ ok: boolean; id: string; photoUploadToken?: string }>(
    `/api/v1/inboxes/${encodeURIComponent(publicId)}/contributions`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function uploadInboxContributionPhoto(
  publicId: string,
  contribId: string,
  photoUploadToken: string,
  file: Blob,
  mimeType: string
) {
  const res = await fetch(
    `/api/v1/inboxes/${encodeURIComponent(publicId)}/contributions/${encodeURIComponent(contribId)}/photo`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': mimeType,
        'X-Upload-Token': photoUploadToken,
        'X-Requested-With': 'ChristmasPostOffice',
      },
      body: file,
      credentials: 'include',
    }
  );
  if (!res.ok) {
    let msg = 'Could not upload photo';
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      if (data?.error?.message) msg = data.error.message;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status, 'PHOTO_UPLOAD_FAILED');
  }
  return (await res.json()) as { ok: boolean; id: string };
}

export async function fetchInboxOwnerPhotoBlobUrl(publicId: string, photoUrl: string): Promise<string> {
  const token = getInMemoryInboxToken(publicId);
  const headers = new Headers({ 'X-Requested-With': 'ChristmasPostOffice' });
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(photoUrl, { headers, credentials: 'include' });
  if (!res.ok) {
    throw new ApiError('Could not load photo', res.status, 'PHOTO_LOAD_FAILED');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function createInboxOwnerSession(publicId: string, ownerSecret: string) {
  const res = await requestJson<{
    authenticated: boolean;
    publicId: string;
    ownerSessionToken: string;
  }>('/api/v1/inbox-owner/session', {
    method: 'POST',
    body: JSON.stringify({ publicId, ownerSecret }),
  });
  setInMemoryInboxToken(publicId, res.ownerSessionToken);
  return res;
}

export interface OwnerInboxView extends PublicInboxView {
  isUnlocked: boolean;
  expiresAt: string;
  contributions: Array<{
    id: string;
    senderName: string;
    isAnonymous: boolean;
    paperStyle: string;
    stampId: string;
    status: string;
    createdAt: string;
    sealed: boolean;
    messageBody: string | null;
    virtualGift: VirtualGift | null;
    photoUrl?: string | null;
    photoFrameStyle?: PhotoFrameStyleId;
    photoCaption?: string;
    attachedSong?: AttachedSong | null;
  }>;
}

export async function fetchOwnerInbox(publicId: string): Promise<OwnerInboxView> {
  return requestJson<OwnerInboxView>(
    `/api/v1/inbox-owner/${encodeURIComponent(publicId)}`,
    {},
    getInMemoryInboxToken(publicId)
  );
}

export async function updateOwnerInbox(
  publicId: string,
  patch: { acceptingContributions?: boolean; allowAnonymous?: boolean; promptMessage?: string }
) {
  return requestJson(
    `/api/v1/inbox-owner/${encodeURIComponent(publicId)}`,
    { method: 'PATCH', body: JSON.stringify(patch) },
    getInMemoryInboxToken(publicId)
  );
}

export async function deleteInboxContribution(publicId: string, contribId: string) {
  return requestJson(
    `/api/v1/inbox-owner/${encodeURIComponent(publicId)}/contributions/${encodeURIComponent(contribId)}`,
    { method: 'DELETE' },
    getInMemoryInboxToken(publicId)
  );
}

export async function deleteInbox(publicId: string) {
  return requestJson(
    `/api/v1/inbox-owner/${encodeURIComponent(publicId)}`,
    { method: 'DELETE' },
    getInMemoryInboxToken(publicId)
  );
}

export async function submitAbuseReport(payload: {
  targetType: 'gift' | 'inbox' | 'contribution';
  targetPublicId: string;
  reason: 'harassment' | 'spam' | 'illegal_content' | 'impersonation' | 'privacy' | 'other';
  details?: string;
}) {
  return requestJson<{ ok: boolean; reportId: string }>('/api/v1/abuse-reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// =========================================================================
// 3D CHRISTMAS TREE ROOMS API
// =========================================================================
export async function createTreeRoom(payload: {
  title: string;
  hostName: string;
  theme?: RoomTheme;
  openImmediately?: boolean;
  unlockLocalDate?: string;
  unlockLocalTime?: string;
  timezone?: string;
}) {
  return requestJson<{
    publicId: string;
    title: string;
    hostName: string;
    theme: RoomTheme;
    unlockAt: string;
    timezone: string;
    roomPath: string;
    ownerSecret: string;
  }>('/api/v1/rooms', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchTreeRoom(publicId: string): Promise<RoomView> {
  return requestJson<RoomView>(`/api/v1/rooms/${encodeURIComponent(publicId)}`);
}

export async function addGiftToRoom(
  publicId: string,
  payload: {
    recipientName: string;
    senderName: string;
    giftItemId: GiftItemId;
    giftReason?: string;
    giftCardDesign: GiftCardDesignId;
    message?: string;
    boxColor: string;
    ribbonColor: DecorationConfig['ribbonColor'];
    posX: number;
    posZ: number;
    rotationY?: number;
    photoFrameStyle?: PhotoFrameStyleId;
    photoCaption?: string;
    attachedSong?: AttachedSong | null;
  }
): Promise<RoomGiftItem> {
  return requestJson<RoomGiftItem>(`/api/v1/rooms/${encodeURIComponent(publicId)}/gifts`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function uploadRoomGiftPhoto(
  publicId: string,
  giftId: string,
  photoUploadToken: string,
  file: Blob,
  mimeType: string
): Promise<{ ok: boolean; id: string; photoUrl: string | null }> {
  const res = await fetch(
    `/api/v1/rooms/${encodeURIComponent(publicId)}/gifts/${encodeURIComponent(giftId)}/photo`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': mimeType,
        'X-Upload-Token': photoUploadToken,
        'X-Requested-With': 'ChristmasPostOffice',
      },
      body: file,
      credentials: 'include',
    }
  );
  if (!res.ok) {
    let msg = 'Could not upload photo';
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      if (data?.error?.message) msg = data.error.message;
    } catch {
      // ignore
    }
    throw new ApiError(msg, res.status, 'PHOTO_UPLOAD_FAILED');
  }
  return (await res.json()) as { ok: boolean; id: string; photoUrl: string | null };
}

export async function moveGiftInRoom(
  publicId: string,
  giftId: string,
  pos: { posX: number; posZ: number; rotationY?: number }
) {
  return requestJson<{ ok: boolean; id: string; posX: number; posZ: number; rotationY: number }>(
    `/api/v1/rooms/${encodeURIComponent(publicId)}/gifts/${encodeURIComponent(giftId)}/position`,
    {
      method: 'PATCH',
      body: JSON.stringify(pos),
    }
  );
}

// =========================================================================
// BACKGROUND MUSIC & GIFT SONG API
// =========================================================================
export async function fetchMusicCatalog(tab: MusicCatalogTab): Promise<MusicTrackItem[]> {
  const res = await requestJson<{ tab: MusicCatalogTab; tracks: MusicTrackItem[] }>(
    `/api/v1/music/catalog?tab=${encodeURIComponent(tab)}`
  );
  return res.tracks ?? [];
}

export async function searchMusic(query: string): Promise<MusicTrackItem[]> {
  const res = await requestJson<{ query: string; tracks: MusicTrackItem[] }>(
    `/api/v1/music/search?q=${encodeURIComponent(query)}`
  );
  return res.tracks ?? [];
}

export async function resolveMusicPreview(params: {
  trackId?: string;
  source?: 'deezer' | 'itunes';
  title?: string;
  artist?: string;
}): Promise<{ previewUrl: string; trackId: string; source: 'deezer' | 'itunes'; artworkUrl: string }> {
  const qs = new URLSearchParams();
  if (params.trackId) qs.set('trackId', params.trackId);
  if (params.source) qs.set('source', params.source);
  if (params.title) qs.set('title', params.title);
  if (params.artist) qs.set('artist', params.artist);
  return requestJson<{ previewUrl: string; trackId: string; source: 'deezer' | 'itunes'; artworkUrl: string }>(
    `/api/v1/music/resolve?${qs.toString()}`
  );
}


