import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createApiApp } from '../server/api';
import { MemoryStorageAdapter, SqliteDbAdapter } from '../server/adapters/sqlite';
import { runScheduledCleanup } from '../server/cleanup';
import {
  decryptLetterEnvelope,
  detectSafeMediaSignature,
  encryptLetterEnvelope,
  generateOwnerSecret,
  generatePublicId,
} from '../shared/crypto';
import {
  decomposeCountdown,
  getDefaultChristmasDate,
  getPhilippineChristmasCountdown,
  isUnlockTimeReached,
  localDateTimeToUtcIso,
} from '../shared/time';
import { clampRoomGiftPosition, findOpenRoomSlot, ROOM_FLOOR_BOUNDS } from '../shared/giftCatalog';
import {
  parseAttachedSongJson,
  sanitizeArtworkUrl,
  sanitizePreviewUrl,
  validateSearchQuery,
  validateTrackId,
} from '../server/music';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');

// Minimal valid 1x1 PNG binary payload (real PNG magic header + chunks)
const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

function setupTestHarness(initialNowIso: string) {
  let currentNowMs = Date.parse(initialNowIso);
  const db = new SqliteDbAdapter(':memory:');
  db.applyMigrations(MIGRATIONS_DIR);
  const storage = new MemoryStorageAdapter();
  const app = createApiApp({
    db,
    storage,
    config: {
      ownerTokenPepper: 'test-pepper-32-bytes-minimum-entropy-value',
      contentKek: 'test-kek-for-envelope-encryption-verification',
      appOrigin: 'http://localhost:3000',
      publicBaseUrl: 'http://localhost:3000',
      now: () => currentNowMs,
    },
  });

  return {
    app,
    db,
    storage,
    setNow(iso: string) {
      currentNowMs = Date.parse(iso);
    },
    getNowMs() {
      return currentNowMs;
    },
    close() {
      db.close();
    },
  };
}

test('pure time conversion: Dec 25 09:00 Asia/Manila converts accurately to 01:00 UTC', () => {
  const utc = localDateTimeToUtcIso('2026-12-25', '09:00', 'Asia/Manila');
  assert.equal(utc, '2026-12-25T01:00:00.000Z');
  assert.equal(isUnlockTimeReached(utc, Date.parse('2026-12-25T00:59:59.999Z')), false);
  assert.equal(isUnlockTimeReached(utc, Date.parse('2026-12-25T01:00:00.000Z')), true);

  const cd = decomposeCountdown(utc, Date.parse('2026-12-24T00:00:00.000Z'));
  assert.equal(cd.isUnlocked, false);
  assert.equal(cd.days, 1);
  assert.equal(cd.hours, 1);

  assert.throws(() => localDateTimeToUtcIso('2026-02-30', '09:00', 'UTC'));
  assert.throws(() => localDateTimeToUtcIso('2026-12-25', '09:00', 'Invalid/Zone'));
});

test('crypto primitives: entropy lengths, AES-GCM envelope encryption & magic-byte validation', async () => {
  const pid = generatePublicId();
  const sec = generateOwnerSecret();
  assert.ok(pid.length >= 21, 'publicId must carry >= 128 bits of entropy');
  assert.ok(sec.length >= 42, 'ownerSecret must carry >= 256 bits of entropy');

  const secretText = 'Dear Clara, meet me beneath the evergreen tree.';
  const env = await encryptLetterEnvelope(secretText, 'unit-test-kek-secret');
  assert.notEqual(env.ciphertext, secretText);
  const decrypted = await decryptLetterEnvelope(env.ciphertext, env.wrappedDek, 'unit-test-kek-secret');
  assert.equal(decrypted, secretText);

  assert.equal(detectSafeMediaSignature(VALID_PNG_BYTES, 'image').valid, true);
  assert.equal(
    detectSafeMediaSignature(new TextEncoder().encode('<svg onload="alert(1)"></svg>'), 'image').valid,
    false
  );
  assert.equal(
    detectSafeMediaSignature(new TextEncoder().encode('<!DOCTYPE html><html><script></script></html>'), 'image').valid,
    false
  );
  assert.equal(
    detectSafeMediaSignature(new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]), 'image').valid,
    false
  );
});

test('end-to-end API security: time lock (423), private media isolation, upload validation, owner auth, revoke & delete', async () => {
  const h = setupTestHarness('2026-12-19T12:00:00.000Z');
  try {
    // 1. Validation rejects missing names
    const badRes = await h.app.request('/api/v1/gifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipientName: '', senderName: 'Sam', letterContent: 'Hi' }),
    });
    assert.equal(badRes.status, 422);

    // 2. Create gift with Idempotency-Key (retrying must not duplicate)
    const createBody = JSON.stringify({
      recipientName: 'Alex',
      senderName: 'Sam',
      dedication: 'Secret dedication',
      deliveryStyle: 'gift_box',
      themeId: 'classic-red',
      letterContent: 'Top secret Christmas letter content!',
      unlockLocalDate: '2026-12-25',
      unlockLocalTime: '09:00',
      timezone: 'Asia/Manila',
      publishNow: false,
    });

    const create1 = await h.app.request('/api/v1/gifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'idem-key-001' },
      body: createBody,
    });
    assert.equal(create1.status, 201);
    const created1 = (await create1.json()) as {
      publicId: string;
      ownerSecret: string;
      ownerSessionToken: string;
      unlockAt: string;
    };
    assert.equal(created1.unlockAt, '2026-12-25T01:00:00.000Z');

    // Verify encrypted at rest in D1 table
    const rawRow = await h.db.first<{ letter_content: string; letter_encrypted: number; owner_secret_hash: string }>(
      `SELECT letter_content, letter_encrypted, owner_secret_hash FROM gifts WHERE public_id = ?`,
      [created1.publicId]
    );
    assert.equal(rawRow?.letter_encrypted, 1);
    assert.notEqual(rawRow?.letter_content, 'Top secret Christmas letter content!');
    assert.notEqual(rawRow?.owner_secret_hash, created1.ownerSecret);

    // Retry with same Idempotency-Key returns same publicId
    const create2 = await h.app.request('/api/v1/gifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'idem-key-001' },
      body: createBody,
    });
    assert.equal(create2.status, 201);
    const created2 = (await create2.json()) as { publicId: string };
    assert.equal(created2.publicId, created1.publicId);

    // 3. Upload valid PNG photo via ticket -> PUT -> complete
    const authUp = await h.app.request(`/api/v1/owner/gifts/${created1.publicId}/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${created1.ownerSessionToken}`,
      },
      body: JSON.stringify({
        mediaType: 'image',
        mimeType: 'image/png',
        byteSize: VALID_PNG_BYTES.byteLength,
        caption: 'Snowy walk',
      }),
    });
    assert.equal(authUp.status, 201);
    const ticket = (await authUp.json()) as { uploadId: string; uploadUrl: string; uploadToken: string };

    // Reject SVG payload masquerading as upload
    const svgUp = await h.app.request(ticket.uploadUrl, {
      method: 'PUT',
      headers: { 'X-Upload-Token': ticket.uploadToken, 'Content-Type': 'image/png' },
      body: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    });
    assert.equal(svgUp.status, 415);

    // Upload genuine PNG
    const pngUp = await h.app.request(ticket.uploadUrl, {
      method: 'PUT',
      headers: { 'X-Upload-Token': ticket.uploadToken, 'Content-Type': 'image/png' },
      body: VALID_PNG_BYTES,
    });
    assert.equal(pngUp.status, 200);

    // Reusing single-use ticket fails with 409
    const reuseUp = await h.app.request(ticket.uploadUrl, {
      method: 'PUT',
      headers: { 'X-Upload-Token': ticket.uploadToken, 'Content-Type': 'image/png' },
      body: VALID_PNG_BYTES,
    });
    assert.equal(reuseUp.status, 409);

    const completeRes = await h.app.request(
      `/api/v1/owner/gifts/${created1.publicId}/uploads/${ticket.uploadId}/complete`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${created1.ownerSessionToken}`,
        },
        body: JSON.stringify({ caption: 'Snowy walk' }),
      }
    );
    assert.equal(completeRes.status, 201);
    const media = (await completeRes.json()) as { id: string; url: string };

    // Publish the gift
    const pubRes = await h.app.request(`/api/v1/gifts/${created1.publicId}/publish`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${created1.ownerSessionToken}` },
    });
    assert.equal(pubRes.status, 200);

    // 4. BEFORE UNLOCK: verify safe metadata leaks NOTHING private
    const lockedMetaRes = await h.app.request(`/api/v1/gifts/${created1.publicId}`);
    assert.equal(lockedMetaRes.status, 200);
    const lockedMetaText = await lockedMetaRes.text();
    const lockedMeta = JSON.parse(lockedMetaText) as Record<string, unknown>;
    assert.equal(lockedMeta.state, 'locked');
    assert.equal(lockedMetaText.includes('Top secret Christmas letter'), false);
    assert.equal(lockedMetaText.includes('Secret dedication'), false);
    assert.equal(lockedMetaText.includes('Snowy walk'), false);
    assert.equal(lockedMetaText.includes(media.id), false);

    // Direct content endpoint BEFORE unlock -> HTTP 423 Locked
    const lockedContentRes = await h.app.request(`/api/v1/gifts/${created1.publicId}/content`);
    assert.equal(lockedContentRes.status, 423);

    // Direct media endpoint BEFORE unlock (without owner token) -> HTTP 423 Locked
    const lockedMediaRes = await h.app.request(media.url);
    assert.equal(lockedMediaRes.status, 423);

    // 5. Recipient URL / wrong secret against Owner API -> 401
    const unauthOwnerRes = await h.app.request(`/api/v1/owner/gifts/${created1.publicId}`);
    assert.equal(unauthOwnerRes.status, 401);

    const badSecretRes = await h.app.request('/api/v1/owner/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicId: created1.publicId, ownerSecret: 'wrong-secret' }),
    });
    assert.equal(badSecretRes.status, 401);

    // CORS rejects unapproved origins
    const badOriginRes = await h.app.request(`/api/v1/gifts/${created1.publicId}`, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(badOriginRes.status, 403);

    // 6. ADVANCE CONTROLLED SERVER CLOCK TO EXACT UNLOCK TIMESTAMP
    h.setNow('2026-12-25T01:00:00.000Z');

    const unlockedMetaRes = await h.app.request(`/api/v1/gifts/${created1.publicId}`);
    assert.equal(unlockedMetaRes.status, 200);
    const unlockedMeta = (await unlockedMetaRes.json()) as { state: string };
    assert.equal(unlockedMeta.state, 'unlocked');

    const unlockedContentRes = await h.app.request(`/api/v1/gifts/${created1.publicId}/content`);
    assert.equal(unlockedContentRes.status, 200);
    const unlockedContent = (await unlockedContentRes.json()) as {
      letter: { body: string };
      media: Array<{ id: string; url: string }>;
    };
    assert.equal(unlockedContent.letter.body, 'Top secret Christmas letter content!');
    assert.equal(unlockedContent.media.length, 1);

    // Private media now streams cleanly with HTTP 200
    const unlockedMediaRes = await h.app.request(media.url);
    assert.equal(unlockedMediaRes.status, 200);
    assert.equal(unlockedMediaRes.headers.get('content-type'), 'image/png');

    // Cross-gift media ID check: create second gift and request gift 1's media through gift 2's URL
    const otherGiftRes = await h.app.request('/api/v1/gifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientName: 'Other',
        senderName: 'Other',
        letterContent: 'Hello',
        unlockAtUtc: '2026-12-25T00:00:00.000Z',
        timezone: 'UTC',
        publishNow: true,
      }),
    });
    const otherGift = (await otherGiftRes.json()) as { publicId: string };
    const crossMediaRes = await h.app.request(
      `/api/v1/gifts/${otherGift.publicId}/media/${media.id}`
    );
    assert.equal(crossMediaRes.status, 404);

    // 7. Owner authenticates via secret, revokes gift, then deletes permanently
    const sessionRes = await h.app.request('/api/v1/owner/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicId: created1.publicId, ownerSecret: created1.ownerSecret }),
    });
    assert.equal(sessionRes.status, 200);
    const { ownerSessionToken } = (await sessionRes.json()) as { ownerSessionToken: string };

    const revokeRes = await h.app.request(`/api/v1/gifts/${created1.publicId}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerSessionToken}` },
    });
    assert.equal(revokeRes.status, 200);

    // Revoked gift denies recipient metadata, content, and media!
    assert.equal((await h.app.request(`/api/v1/gifts/${created1.publicId}`)).status, 403);
    assert.equal((await h.app.request(`/api/v1/gifts/${created1.publicId}/content`)).status, 403);
    assert.equal((await h.app.request(media.url)).status, 403);

    // Permanent deletion removes D1 media row AND private R2 object
    const mediaRowBefore = await h.db.first<{ object_key: string }>(
      `SELECT object_key FROM gift_media WHERE id = ?`,
      [media.id]
    );
    assert.ok(mediaRowBefore?.object_key);
    assert.equal(h.storage.has(mediaRowBefore.object_key), true);

    const delRes = await h.app.request(`/api/v1/gifts/${created1.publicId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerSessionToken}` },
    });
    assert.equal(delRes.status, 200);
    assert.equal(h.storage.has(mediaRowBefore.object_key), false);
    assert.equal((await h.app.request(`/api/v1/gifts/${created1.publicId}`)).status, 404);
  } finally {
    h.close();
  }
});

test('Phase 9 Secret Christmas Inbox + Cron scheduled cleanup', async () => {
  const h = setupTestHarness('2026-12-20T10:00:00.000Z');
  try {
    const createRes = await h.app.request('/api/v1/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Maya',
        allowAnonymous: true,
        unlockLocalDate: '2026-12-25',
        unlockLocalTime: '09:00',
        timezone: 'UTC',
      }),
    });
    assert.equal(createRes.status, 201);
    const inbox = (await createRes.json()) as {
      publicId: string;
      ownerSecret: string;
      ownerSessionToken: string;
    };

    // Submit anonymous note
    const contribRes = await h.app.request(`/api/v1/inboxes/${inbox.publicId}/contributions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isAnonymous: true,
        messageBody: 'Merry Christmas Maya! You made this year brighter.',
        paperStyle: 'warm-cream',
        stampId: 'evergreen-pine',
      }),
    });
    assert.equal(contribRes.status, 201);

    // Owner view BEFORE Dec 25 sees sealed note without messageBody
    const ownerLockedRes = await h.app.request(`/api/v1/inbox-owner/${inbox.publicId}`, {
      headers: { Authorization: `Bearer ${inbox.ownerSessionToken}` },
    });
    assert.equal(ownerLockedRes.status, 200);
    const ownerLocked = (await ownerLockedRes.json()) as {
      isUnlocked: boolean;
      contributions: Array<{ sealed: boolean; messageBody: string | null }>;
    };
    assert.equal(ownerLocked.isUnlocked, false);
    assert.equal(ownerLocked.contributions[0].sealed, true);
    assert.equal(ownerLocked.contributions[0].messageBody, null);

    // Advance server clock to Dec 25 -> message unlocks!
    h.setNow('2026-12-25T09:00:00.000Z');
    const ownerUnlockedRes = await h.app.request(`/api/v1/inbox-owner/${inbox.publicId}`, {
      headers: { Authorization: `Bearer ${inbox.ownerSessionToken}` },
    });
    const ownerUnlocked = (await ownerUnlockedRes.json()) as {
      isUnlocked: boolean;
      contributions: Array<{ sealed: boolean; messageBody: string | null }>;
    };
    assert.equal(ownerUnlocked.isUnlocked, true);
    assert.equal(
      ownerUnlocked.contributions[0].messageBody,
      'Merry Christmas Maya! You made this year brighter.'
    );

    // Advance 91 days past unlock -> Cron scheduled cleanup expires inbox cleanly
    h.setNow('2027-03-27T00:00:00.000Z');
    const summary = await runScheduledCleanup(h.db, h.storage, h.getNowMs());
    assert.equal(summary.expiredInboxes, 1);
    assert.equal((await h.app.request(`/api/v1/inboxes/${inbox.publicId}`)).status, 403);
  } finally {
    h.close();
  }
});

test('3D Christmas Tree Room: floor clamping, single-gift boxes, card designs & server time-lock', async () => {
  // 1. Pure floor clamping math (keeps boxes clear of tree trunk and within room rug)
  const tooClose = clampRoomGiftPosition(0.2, 0.1);
  assert.ok(Math.hypot(tooClose.x, tooClose.z) >= ROOM_FLOOR_BOUNDS.MIN_RADIUS - 0.02);

  const tooFar = clampRoomGiftPosition(9.5, 4.0);
  assert.ok(Math.hypot(tooFar.x, tooFar.z) <= ROOM_FLOOR_BOUNDS.MAX_RADIUS + 0.02);

  const openSlot = findOpenRoomSlot([{ posX: 2.0, posZ: 1.2 }]);
  assert.ok(Math.hypot(openSlot.x - 2.0, openSlot.z - 1.2) >= ROOM_FLOOR_BOUNDS.MIN_BOX_SPACING - 0.05);

  // 2. Collaborative Room API with server-enforced Dec 25 lock
  const h = setupTestHarness('2026-12-20T10:00:00.000Z');
  try {
    const createRes = await h.app.request('/api/v1/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Reyes Holiday Tree',
        hostName: 'Richard',
        theme: 'bright-studio',
        openImmediately: false,
        unlockLocalDate: '2026-12-25',
        unlockLocalTime: '09:00',
        timezone: 'UTC',
      }),
    });
    assert.equal(createRes.status, 201);
    const createdRoom = (await createRes.json()) as { publicId: string; roomPath: string };
    assert.ok(createdRoom.roomPath.startsWith('/room/'));

    // Place a gift box with 1 3D gift (rose), reason, and Midnight Stars gift card
    const addRes = await h.app.request(`/api/v1/rooms/${createdRoom.publicId}/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientName: 'Sofia',
        senderName: 'Richard',
        giftItemId: 'rose',
        giftReason: 'A rose because I love my gf so much',
        giftCardDesign: 'midnight-stars',
        message: 'Merry Christmas my love!',
        boxColor: '#C8232C',
        ribbonColor: 'antique-gold',
        posX: 0.1, // Too close to trunk -> server clamps cleanly!
        posZ: 0.1,
        rotationY: 0.4,
      }),
    });
    assert.equal(addRes.status, 201);
    const placed = (await addRes.json()) as {
      id: string;
      posX: number;
      posZ: number;
      isUnlocked: boolean;
      giftItemId?: string;
    };
    assert.ok(Math.hypot(placed.posX, placed.posZ) >= ROOM_FLOOR_BOUNDS.MIN_RADIUS - 0.02);
    assert.equal(placed.isUnlocked, false);
    assert.equal(placed.giftItemId, undefined); // Server withholds interior gift before Dec 25!

    // Reposition gift box anywhere on floor
    const moveRes = await h.app.request(`/api/v1/rooms/${createdRoom.publicId}/gifts/${placed.id}/position`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ posX: -3.2, posZ: 2.1, rotationY: 1.1 }),
    });
    assert.equal(moveRes.status, 200);
    const moved = (await moveRes.json()) as { posX: number; posZ: number; rotationY: number };
    assert.equal(moved.posX, -3.2);
    assert.equal(moved.posZ, 2.1);

    // Advance server clock past Dec 25 -> 3D gift, reason & card message unlock!
    h.setNow('2026-12-25T10:00:00.000Z');
    const getRes = await h.app.request(`/api/v1/rooms/${createdRoom.publicId}`);
    assert.equal(getRes.status, 200);
    const roomView = (await getRes.json()) as {
      isUnlocked: boolean;
      gifts: Array<{ giftItemId?: string; giftReason?: string; giftCardDesign: string; posX: number }>;
    };
    assert.equal(roomView.isUnlocked, true);
    assert.equal(roomView.gifts.length, 1);
    assert.equal(roomView.gifts[0].giftItemId, 'rose');
    assert.equal(roomView.gifts[0].giftReason, 'A rose because I love my gf so much');
    assert.equal(roomView.gifts[0].giftCardDesign, 'midnight-stars');
    assert.equal(roomView.gifts[0].posX, -3.2);
  } finally {
    h.close();
  }
});

test('Cloudflare R2 Polaroid Photos: Tree Room & Secret Box upload validation, single-use tokens, auth & time-lock', async () => {
  const validPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  ]);
  const spoofedSvg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

  const h = setupTestHarness('2026-12-20T10:00:00.000Z');
  try {
    // ------------------------------------------------------------------
    // A. TREE ROOM GIFT PHOTO UPLOAD + TIME-LOCK + CLEANUP
    // ------------------------------------------------------------------
    const createRoomRes = await h.app.request('/api/v1/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Polaroid Tree Room',
        hostName: 'Ana',
        theme: 'bright-studio',
        openImmediately: false,
        unlockLocalDate: '2026-12-25',
        unlockLocalTime: '09:00',
        timezone: 'UTC',
      }),
    });
    assert.equal(createRoomRes.status, 201);
    const room = (await createRoomRes.json()) as { publicId: string };

    const addGiftRes = await h.app.request(`/api/v1/rooms/${room.publicId}/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientName: 'Leo',
        senderName: 'Ana',
        giftItemId: 'camera',
        giftReason: 'For all our memories',
        giftCardDesign: 'crimson-holly',
        message: 'Happy Holidays!',
        boxColor: '#DC2F40',
        ribbonColor: 'antique-gold',
        posX: 2.2,
        posZ: 1.4,
        rotationY: 0,
        photoFrameStyle: 'pasko-gold',
        photoCaption: 'Tagaytay sunset',
      }),
    });
    assert.equal(addGiftRes.status, 201);
    const placedGift = (await addGiftRes.json()) as {
      id: string;
      photoUploadToken?: string;
      photoUrl?: string;
    };
    assert.ok(placedGift.photoUploadToken, 'Expected single-use photoUploadToken');
    assert.equal(placedGift.photoUrl, undefined);

    // 1. Missing or invalid token -> 401
    const badTokRes = await h.app.request(`/api/v1/rooms/${room.publicId}/gifts/${placedGift.id}/photo`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png', 'X-Upload-Token': 'forged.token' },
      body: validPng,
    });
    assert.equal(badTokRes.status, 401);

    // 2. Spoofed SVG disguised as image/png -> 415
    const spoofRes = await h.app.request(`/api/v1/rooms/${room.publicId}/gifts/${placedGift.id}/photo`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png', 'X-Upload-Token': placedGift.photoUploadToken! },
      body: spoofedSvg,
    });
    assert.equal(spoofRes.status, 415);

    // 3. Valid PNG upload -> 200
    const uploadRes = await h.app.request(`/api/v1/rooms/${room.publicId}/gifts/${placedGift.id}/photo`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png', 'X-Upload-Token': placedGift.photoUploadToken! },
      body: validPng,
    });
    assert.equal(uploadRes.status, 200);

    // 4. Duplicate upload on same gift -> 409
    const dupRes = await h.app.request(`/api/v1/rooms/${room.publicId}/gifts/${placedGift.id}/photo`, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png', 'X-Upload-Token': placedGift.photoUploadToken! },
      body: validPng,
    });
    assert.equal(dupRes.status, 409);

    // 5. Locked room -> GET photo returns 423 and room listing omits photoUrl
    const lockedPhotoRes = await h.app.request(`/api/v1/rooms/${room.publicId}/gifts/${placedGift.id}/photo`);
    assert.equal(lockedPhotoRes.status, 423);
    const lockedRoomView = (await (await h.app.request(`/api/v1/rooms/${room.publicId}`)).json()) as {
      gifts: Array<{ photoUrl?: string }>;
    };
    assert.equal(lockedRoomView.gifts[0].photoUrl, undefined);

    // ------------------------------------------------------------------
    // B. SECRET BOX CONTRIBUTION PHOTO UPLOAD + OWNER AUTH + TIME-LOCK
    // ------------------------------------------------------------------
    const inboxRes = await h.app.request('/api/v1/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Clara',
        allowAnonymous: true,
        unlockLocalDate: '2026-12-25',
        unlockLocalTime: '09:00',
        timezone: 'UTC',
      }),
    });
    assert.equal(inboxRes.status, 201);
    const inbox = (await inboxRes.json()) as {
      publicId: string;
      ownerSessionToken: string;
    };

    const contribRes = await h.app.request(`/api/v1/inboxes/${inbox.publicId}/contributions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isAnonymous: true,
        messageBody: 'A secret Christmas memory for you!',
        paperStyle: 'warm-cream',
        stampId: 'winter-star',
        photoFrameStyle: 'starry-night',
        photoCaption: 'Simbang Gabi',
      }),
    });
    assert.equal(contribRes.status, 201);
    const contrib = (await contribRes.json()) as { id: string; photoUploadToken?: string };
    assert.ok(contrib.photoUploadToken);

    // Spoofed SVG rejected -> 415
    const badContribPhoto = await h.app.request(
      `/api/v1/inboxes/${inbox.publicId}/contributions/${contrib.id}/photo`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png', 'X-Upload-Token': contrib.photoUploadToken! },
        body: spoofedSvg,
      }
    );
    assert.equal(badContribPhoto.status, 415);

    // Valid PNG accepted -> 200
    const okContribPhoto = await h.app.request(
      `/api/v1/inboxes/${inbox.publicId}/contributions/${contrib.id}/photo`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png', 'X-Upload-Token': contrib.photoUploadToken! },
        body: validPng,
      }
    );
    assert.equal(okContribPhoto.status, 200);

    // Unauthenticated access -> 401
    const unauthPhoto = await h.app.request(
      `/api/v1/inbox-owner/${inbox.publicId}/contributions/${contrib.id}/photo`
    );
    assert.equal(unauthPhoto.status, 401);

    // Authenticated owner before Dec 25 -> 423
    const lockedOwnerPhoto = await h.app.request(
      `/api/v1/inbox-owner/${inbox.publicId}/contributions/${contrib.id}/photo`,
      { headers: { Authorization: `Bearer ${inbox.ownerSessionToken}` } }
    );
    assert.equal(lockedOwnerPhoto.status, 423);

    // Advance clock past Dec 25 -> BOTH Room photo & Owner Secret Box photo unlock with nosniff!
    h.setNow('2026-12-25T10:00:00.000Z');

    const unlockedRoomPhoto = await h.app.request(
      `/api/v1/rooms/${room.publicId}/gifts/${placedGift.id}/photo`
    );
    assert.equal(unlockedRoomPhoto.status, 200);
    assert.equal(unlockedRoomPhoto.headers.get('Content-Type'), 'image/png');
    assert.equal(unlockedRoomPhoto.headers.get('X-Content-Type-Options'), 'nosniff');

    const unlockedRoomView = (await (await h.app.request(`/api/v1/rooms/${room.publicId}`)).json()) as {
      gifts: Array<{ photoUrl?: string; photoFrameStyle?: string; photoCaption?: string }>;
    };
    assert.ok(unlockedRoomView.gifts[0].photoUrl?.includes('/photo'));
    assert.equal(unlockedRoomView.gifts[0].photoFrameStyle, 'pasko-gold');
    assert.equal(unlockedRoomView.gifts[0].photoCaption, 'Tagaytay sunset');

    const unlockedOwnerPhoto = await h.app.request(
      `/api/v1/inbox-owner/${inbox.publicId}/contributions/${contrib.id}/photo`,
      { headers: { Authorization: `Bearer ${inbox.ownerSessionToken}` } }
    );
    assert.equal(unlockedOwnerPhoto.status, 200);
    assert.equal(unlockedOwnerPhoto.headers.get('Content-Type'), 'image/png');
    assert.equal(unlockedOwnerPhoto.headers.get('X-Content-Type-Options'), 'nosniff');

    const unlockedOwnerInbox = (await (
      await h.app.request(`/api/v1/inbox-owner/${inbox.publicId}`, {
        headers: { Authorization: `Bearer ${inbox.ownerSessionToken}` },
      })
    ).json()) as {
      contributions: Array<{ photoUrl?: string; photoFrameStyle?: string; photoCaption?: string }>;
    };
    assert.ok(unlockedOwnerInbox.contributions[0].photoUrl?.includes('/photo'));
    assert.equal(unlockedOwnerInbox.contributions[0].photoFrameStyle, 'starry-night');
    assert.equal(unlockedOwnerInbox.contributions[0].photoCaption, 'Simbang Gabi');
  } finally {
    h.close();
  }
});

test('Background Music helpers & Gift Box Song persistence + strict time-lock across Single, Tree Room, and Secret Box', async () => {
  // 1. Pure URL & input validation guards (SSRF & XSS hardening)
  assert.equal(validateTrackId('63760224'), '63760224');
  assert.equal(validateTrackId('not-a-number'), null);
  assert.equal(validateTrackId('1234/../../admin'), null);

  assert.equal(validateSearchQuery('Jose Mari Chan'), 'Jose Mari Chan');
  assert.equal(validateSearchQuery('   '), null);
  assert.equal(validateSearchQuery('a'.repeat(81)), null);

  assert.equal(
    sanitizeArtworkUrl('https://e-cdns-images.dzcdn.net/images/cover/abc/250x250.jpg'),
    'https://e-cdns-images.dzcdn.net/images/cover/abc/250x250.jpg'
  );
  assert.equal(sanitizeArtworkUrl('http://e-cdns-images.dzcdn.net/images/cover/abc.jpg'), '');
  assert.equal(sanitizeArtworkUrl('https://evil.example/tracker.png'), '');
  assert.equal(sanitizeArtworkUrl('javascript:alert(1)'), '');

  assert.equal(
    sanitizePreviewUrl('https://cdnt-preview.dzcdn.net/api/1/1/a/b/c.mp3'),
    'https://cdnt-preview.dzcdn.net/api/1/1/a/b/c.mp3'
  );
  assert.equal(sanitizePreviewUrl('https://evil.example/malware.mp3'), '');

  const parsedSong = parseAttachedSongJson(
    JSON.stringify({
      trackId: '63760224',
      title: 'Christmas in Our Hearts',
      artist: 'Jose Mari Chan',
      artworkUrl: 'https://evil.example/bad.jpg',
      source: 'deezer',
    })
  );
  assert.equal(parsedSong?.trackId, '63760224');
  assert.equal(parsedSong?.artworkUrl, ''); // Non-allowlisted artwork stripped

  const sampleSong = {
    trackId: '63760224',
    title: 'Christmas in Our Hearts',
    artist: 'Jose Mari Chan',
    artworkUrl: 'https://e-cdns-images.dzcdn.net/images/cover/abc/250x250.jpg',
    explicit: false,
    source: 'deezer' as const,
  };

  const h = setupTestHarness('2026-12-20T10:00:00.000Z');
  try {
    // 2. Music API strict input validation (deterministic, no external network needed)
    assert.equal((await h.app.request('/api/v1/music/catalog?tab=invalid')).status, 400);
    assert.equal((await h.app.request('/api/v1/music/search?q=')).status, 400);
    assert.equal((await h.app.request('/api/v1/music/preview/not-a-number')).status, 400);
    assert.equal((await h.app.request('/api/v1/music/resolve')).status, 400);

    // 3. Single Gift Box: attachedSong withheld when locked, returned when unlocked
    const giftRes = await h.app.request('/api/v1/gifts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientName: 'Sofia',
        senderName: 'Miguel',
        dedication: 'Play this while reading!',
        deliveryStyle: 'gift_box',
        themeId: 'classic-red',
        decoration: {
          giftItemId: 'rose',
          attachedSong: sampleSong,
        },
        letterContent: 'Merry Christmas Sofia!',
        unlockLocalDate: '2026-12-25',
        unlockLocalTime: '09:00',
        timezone: 'UTC',
        publishNow: true,
      }),
    });
    assert.equal(giftRes.status, 201);
    const createdGift = (await giftRes.json()) as { publicId: string };

    // Locked metadata must NOT leak attachedSong title/trackId
    const lockedGiftMetaText = await (await h.app.request(`/api/v1/gifts/${createdGift.publicId}`)).text();
    assert.equal(lockedGiftMetaText.includes('Christmas in Our Hearts'), false);
    assert.equal((await h.app.request(`/api/v1/gifts/${createdGift.publicId}/content`)).status, 423);

    // 4. Tree Room Gift: attachedSong withheld while locked, returned on unlock
    const roomRes = await h.app.request('/api/v1/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Carol Tree Room',
        hostName: 'Miguel',
        theme: 'bright-studio',
        openImmediately: false,
        unlockLocalDate: '2026-12-25',
        unlockLocalTime: '09:00',
        timezone: 'UTC',
      }),
    });
    assert.equal(roomRes.status, 201);
    const room = (await roomRes.json()) as { publicId: string };

    const addRoomGiftRes = await h.app.request(`/api/v1/rooms/${room.publicId}/gifts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientName: 'Sofia',
        senderName: 'Miguel',
        giftItemId: 'music-box',
        giftCardDesign: 'crimson-holly',
        message: 'Listen to our song!',
        boxColor: '#DC2F40',
        ribbonColor: 'antique-gold',
        posX: 2.4,
        posZ: 1.3,
        rotationY: 0,
        attachedSong: sampleSong,
      }),
    });
    assert.equal(addRoomGiftRes.status, 201);
    const lockedRoomGift = (await addRoomGiftRes.json()) as { attachedSong?: unknown };
    assert.equal(lockedRoomGift.attachedSong, undefined);

    const lockedRoomView = (await (await h.app.request(`/api/v1/rooms/${room.publicId}`)).json()) as {
      gifts: Array<{ attachedSong?: unknown }>;
    };
    assert.equal(lockedRoomView.gifts[0].attachedSong, undefined);

    // 5. Secret Box Contribution: attachedSong withheld while sealed, returned on unlock
    const inboxRes = await h.app.request('/api/v1/inboxes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        displayName: 'Sofia',
        allowAnonymous: true,
        unlockLocalDate: '2026-12-25',
        unlockLocalTime: '09:00',
        timezone: 'UTC',
      }),
    });
    assert.equal(inboxRes.status, 201);
    const inbox = (await inboxRes.json()) as { publicId: string; ownerSessionToken: string };

    const contribRes = await h.app.request(`/api/v1/inboxes/${inbox.publicId}/contributions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isAnonymous: true,
        messageBody: 'A secret holiday song just for you.',
        paperStyle: 'warm-cream',
        stampId: 'winter-star',
        attachedSong: sampleSong,
      }),
    });
    assert.equal(contribRes.status, 201);

    const lockedOwnerInbox = (await (
      await h.app.request(`/api/v1/inbox-owner/${inbox.publicId}`, {
        headers: { Authorization: `Bearer ${inbox.ownerSessionToken}` },
      })
    ).json()) as { contributions: Array<{ sealed: boolean; attachedSong?: unknown }> };
    assert.equal(lockedOwnerInbox.contributions[0].sealed, true);
    assert.equal(lockedOwnerInbox.contributions[0].attachedSong, null);

    // 6. Advance server clock past Dec 25 -> ALL 3 box types reveal attachedSong cleanly!
    h.setNow('2026-12-25T10:00:00.000Z');

    const unlockedGiftContent = (await (
      await h.app.request(`/api/v1/gifts/${createdGift.publicId}/content`)
    ).json()) as { decoration: { attachedSong?: { trackId: string; title: string } } };
    assert.equal(unlockedGiftContent.decoration.attachedSong?.trackId, '63760224');
    assert.equal(unlockedGiftContent.decoration.attachedSong?.title, 'Christmas in Our Hearts');

    const unlockedRoomView = (await (await h.app.request(`/api/v1/rooms/${room.publicId}`)).json()) as {
      gifts: Array<{ attachedSong?: { trackId: string; title: string } }>;
    };
    assert.equal(unlockedRoomView.gifts[0].attachedSong?.trackId, '63760224');
    assert.equal(unlockedRoomView.gifts[0].attachedSong?.title, 'Christmas in Our Hearts');

    const unlockedOwnerInbox = (await (
      await h.app.request(`/api/v1/inbox-owner/${inbox.publicId}`, {
        headers: { Authorization: `Bearer ${inbox.ownerSessionToken}` },
      })
    ).json()) as { contributions: Array<{ sealed: boolean; attachedSong?: { trackId: string; title: string } }> };
    assert.equal(unlockedOwnerInbox.contributions[0].sealed, false);
    assert.equal(unlockedOwnerInbox.contributions[0].attachedSong?.trackId, '63760224');
    assert.equal(unlockedOwnerInbox.contributions[0].attachedSong?.title, 'Christmas in Our Hearts');
  } finally {
    h.close();
  }
});

test('Philippine Standard Time (Asia/Manila) Pasko countdown shows 4 days on Dec 20 PHT and handles Eve/Day/Rollover', () => {
  // Dec 20, 2026 17:19 PHT (01:19 PST / 09:19 UTC) -> 4 days, 6 hours remaining until Dec 25 00:00 PHT
  const dec20Pht = Date.parse('2026-12-20T09:19:14.000Z');
  const cd20 = getPhilippineChristmasCountdown(dec20Pht);
  assert.equal(cd20.days, 4);
  assert.equal(cd20.hours, 6);
  assert.equal(cd20.primaryValue, '4 days');
  assert.equal(cd20.suffixLabel, 'to Pasko');
  assert.equal(cd20.isChristmasDay, false);
  assert.equal(getDefaultChristmasDate(new Date(dec20Pht)), '2026-12-25');

  // Dec 24, 2026 12:00 PHT (04:00 UTC) -> Christmas Eve, 12 hours remaining
  const dec24NoonPht = Date.parse('2026-12-24T04:00:00.000Z');
  const cd24 = getPhilippineChristmasCountdown(dec24NoonPht);
  assert.equal(cd24.days, 0);
  assert.equal(cd24.hours, 12);
  assert.equal(cd24.isChristmasEve, true);
  assert.equal(cd24.primaryValue, '12 hours');

  // Dec 25, 2026 00:05 PHT (Dec 24 16:05 UTC) -> Christmas Day in the Philippines!
  const dec25Pht = Date.parse('2026-12-24T16:05:00.000Z');
  const cd25 = getPhilippineChristmasCountdown(dec25Pht);
  assert.equal(cd25.isChristmasDay, true);
  assert.equal(cd25.primaryValue, 'Maligayang Pasko!');

  // Dec 26, 2026 09:00 PHT -> rolls cleanly to 2027-12-25
  const dec26Pht = Date.parse('2026-12-26T01:00:00.000Z');
  const cd26 = getPhilippineChristmasCountdown(dec26Pht);
  assert.equal(cd26.isChristmasDay, false);
  assert.equal(cd26.days, 363);
  assert.equal(getDefaultChristmasDate(new Date(dec26Pht)), '2027-12-25');
});



