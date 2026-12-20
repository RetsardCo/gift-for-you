import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/api';
import { LocalPrivateStorageAdapter, SqliteDbAdapter } from './server/adapters/sqlite';
import { runScheduledCleanup } from './server/cleanup';
import { hashOwnerSecret } from './shared/crypto';
import { computeGiftExpirationIso, getDefaultChristmasDate, localDateTimeToUtcIso } from './shared/time';

const PORT = 3000;
const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, '.data');
const DB_PATH = path.join(DATA_DIR, 'christmas-post-office.sqlite');
const R2_LOCAL_DIR = path.join(DATA_DIR, 'r2-objects');
const MIGRATIONS_DIR = path.join(ROOT, 'migrations');

// Read server secret from process.env with ephemeral in-memory fallback (never hardcoded or written to disk)
const OWNER_TOKEN_PEPPER =
  process.env.OWNER_TOKEN_PEPPER?.trim() || crypto.randomBytes(32).toString('hex');
const CONTENT_KEK = process.env.CONTENT_KEK?.trim() || undefined;
const APP_ORIGIN = process.env.APP_ORIGIN?.trim() || process.env.APP_URL?.trim() || `http://localhost:${PORT}`;
const PUBLIC_BASE_URL =
  process.env.PUBLIC_BASE_URL?.trim() || process.env.APP_URL?.trim() || `http://localhost:${PORT}`;

/**
 * Seeds two deterministic sample deliveries on first run so visitors can experience
 * both a sealed December 25 time-locked delivery and a ready-to-open delivery immediately.
 */
async function seedSampleDeliveries(db: SqliteDbAdapter): Promise<void> {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  // 1. Sealed Christmas Delivery (locked until Dec 25 at 09:00 Asia/Manila — server-enforced!)
  const lockedPublicId = 'demo-christmas-sealed';
  const existingLocked = await db.first<{ id: string }>(
    `SELECT id FROM gifts WHERE public_id = ?`,
    [lockedPublicId]
  );
  if (!existingLocked) {
    const christmasDate = getDefaultChristmasDate(new Date(now));
    const unlockAt = localDateTimeToUtcIso(christmasDate, '09:00', 'Asia/Manila');
    const hash = await hashOwnerSecret('demo-locked-readonly-secret', OWNER_TOKEN_PEPPER);
    await db.run(
      `INSERT INTO gifts (
        id, public_id, owner_secret_hash, status, recipient_name, sender_name, dedication,
        delivery_style, theme_id, decoration_json, letter_content, letter_encrypted,
        virtual_gifts_json, unlock_at, timezone, opened_count, version,
        created_at, updated_at, published_at, expires_at
      ) VALUES (?, ?, ?, 'published', ?, ?, ?, 'gift_box', 'classic-red', ?, ?, 0, ?, ?, 'Asia/Manila', 0, 1, ?, ?, ?, ?)`,
      [
        'seed-gift-locked-01',
        lockedPublicId,
        hash,
        'Clara Vance',
        'Arthur Vance',
        'To be opened beside the morning kettle on Christmas Day.',
        JSON.stringify({
          paperStyle: 'warm-cream',
          letterFont: 'serif',
          inkColor: 'charcoal',
          signature: 'With warmth, Arthur',
          letterDateLabel: 'December 25',
          ribbonColor: 'antique-gold',
          waxSeal: 'pine-sprig',
          stampId: 'evergreen-pine',
          ornamentId: 'pine-sprig',
          packageColor: '#8B1E24',
          ambienceId: 'fireplace',
          postmarkCity: 'Cotswolds Post',
        }),
        'Dear Clara,\n\nThis letter stays sealed by the server until Christmas morning so that you get to break the wax seal right on schedule.\n\nThank you for every quiet Sunday walk, every pot of tea, and all the laughter you brought into this year. Here is to a bright, unhurried new year ahead.',
        JSON.stringify([
          {
            id: 'vg-demo-locked-1',
            kind: 'coupon',
            title: 'Winter Bookshop Afternoon',
            description: 'Pick any two hardcovers and a pot of spiced tea at our favorite corner bookshop — my treat.',
            redeemNote: 'Redeemable any snowy weekend this winter',
          },
        ]),
        unlockAt,
        nowIso,
        nowIso,
        nowIso,
        computeGiftExpirationIso('published', unlockAt, now),
      ]
    );
  }

  // 2. Ready-to-Open Sample Delivery (already past unlock timestamp so visitors can experience the full 3D unwrapping)
  const readyPublicId = 'demo-christmas-ready';
  const existingReady = await db.first<{ id: string }>(
    `SELECT id FROM gifts WHERE public_id = ?`,
    [readyPublicId]
  );
  if (!existingReady) {
    const unlockAt = new Date(now - 3600_000).toISOString();
    const hash = await hashOwnerSecret('demo-ready-readonly-secret', OWNER_TOKEN_PEPPER);
    await db.run(
      `INSERT INTO gifts (
        id, public_id, owner_secret_hash, status, recipient_name, sender_name, dedication,
        delivery_style, theme_id, decoration_json, letter_content, letter_encrypted,
        virtual_gifts_json, unlock_at, timezone, opened_count, version,
        created_at, updated_at, published_at, expires_at
      ) VALUES (?, ?, ?, 'published', ?, ?, ?, 'envelope', 'forest-pine', ?, ?, 0, ?, ?, 'UTC', 0, 1, ?, ?, ?, ?)`,
      [
        'seed-gift-ready-01',
        readyPublicId,
        hash,
        'Eleanor & Sam',
        'Julian',
        'A small holiday dispatch from across the miles.',
        JSON.stringify({
          paperStyle: 'linen-ivory',
          letterFont: 'serif',
          inkColor: 'pine',
          signature: 'Always yours, Julian',
          letterDateLabel: 'December 25',
          ribbonColor: 'antique-gold',
          waxSeal: 'north-star',
          stampId: 'winter-star',
          ornamentId: 'star-charm',
          packageColor: '#C8232C',
          ambienceId: 'winter-music-box',
          postmarkCity: 'North Post Bureau',
          giftItemId: 'rose',
          giftReason: 'A velvet red rose because you bring warmth and joy to every winter.',
          giftCardDesign: 'crimson-holly',
        }),
        'Dearest Eleanor & Sam,\n\nEven when December gets loud and rushed, sitting down to write you a proper letter feels like lighting a lantern in a quiet room.\n\nThank you for being the kind of friends who remember the small stories and celebrate the ordinary milestones. Wishing you pine needles, warm cocoa, and an unhurried Christmas morning.',
        JSON.stringify([
          {
            id: 'vg-demo-ready-1',
            kind: 'promise',
            title: 'Homemade Cinnamon Brioche Brunch',
            description: 'Freshly baked brioche, dark roast coffee, and zero alarms on the morning of your choosing.',
            redeemNote: 'No expiration — just text 24 hours ahead',
          },
        ]),
        unlockAt,
        nowIso,
        nowIso,
        nowIso,
        computeGiftExpirationIso('published', unlockAt, now),
      ]
    );
  }

  // 3. Seeded Interactive 3D Christmas Tree Room ('demo-christmas-tree') with 4 placed gift boxes
  const demoRoomPublicId = 'demo-christmas-tree';
  const existingRoom = await db.first<{ id: string }>(
    `SELECT id FROM rooms WHERE public_id = ?`,
    [demoRoomPublicId]
  );
  if (!existingRoom) {
    const roomUnlockAt = new Date(now - 3600_000).toISOString();
    const roomHash = await hashOwnerSecret('demo-tree-room-secret', OWNER_TOKEN_PEPPER);
    await db.run(
      `INSERT INTO rooms (
        id, public_id, owner_secret_hash, title, host_name, theme,
        unlock_at, timezone, status, created_at, updated_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, 'bright-studio', ?, 'UTC', 'active', ?, ?, ?)`,
      [
        'seed-room-01',
        demoRoomPublicId,
        roomHash,
        'The Holiday Tree Room',
        'Clara & Friends',
        roomUnlockAt,
        nowIso,
        nowIso,
        computeGiftExpirationIso('published', roomUnlockAt, now),
      ]
    );

    const seedBoxes = [
      {
        id: 'seed-rg-1',
        to: 'My Love, Sofia',
        from: 'Miguel',
        item: 'rose',
        reason: 'A red rose because I love you more than words can say.',
        card: 'crimson-holly',
        msg: 'Dearest Sofia,\n\nThank you for making this whole year feel warm, joyful, and bright. Merry Christmas, my love.',
        color: '#DC2F40',
        ribbon: 'antique-gold',
        x: -2.9,
        z: 2.15,
        rot: 0.34,
      },
      {
        id: 'seed-rg-2',
        to: 'Little Mia',
        from: 'Tita Bea',
        item: 'teddy-bear',
        reason: 'A cuddly teddy bear so you always have a warm bedtime hug.',
        card: 'candy-stripe',
        msg: 'Have the sweetest, coziest Pasko morning ever, Mia! Love always, Tita Bea.',
        color: '#1D8A4E',
        ribbon: 'ivory',
        x: 3.05,
        z: 2.05,
        rot: -0.45,
      },
      {
        id: 'seed-rg-3',
        to: 'Marco',
        from: 'Elena',
        item: 'knit-scarf',
        reason: 'A hand-knitted winter scarf to keep you cozy on chilly December nights.',
        card: 'midnight-stars',
        msg: 'Here is to many more winter adventures and late-night cocoa runs together.',
        color: '#2B52B8',
        ribbon: 'antique-gold',
        x: -2.7,
        z: -2.35,
        rot: 0.78,
      },
      {
        id: 'seed-rg-4',
        to: 'Mom & Dad',
        from: 'Leo',
        item: 'star-lantern',
        reason: 'A glowing Pampanga Capiz Parol to light up our holiday home.',
        card: 'kraft-post',
        msg: 'Maligayang Pasko, Mom & Dad! Grateful every day for your warmth and love.',
        color: '#F0546E',
        ribbon: 'ivory',
        x: 2.85,
        z: -2.15,
        rot: -0.82,
      },
    ];

    for (const b of seedBoxes) {
      await db.run(
        `INSERT INTO room_gifts (
          id, room_id, recipient_name, sender_name, gift_item_id, gift_reason,
          gift_card_design, message, box_color, ribbon_color,
          pos_x, pos_z, rotation_y, status, created_at
        ) VALUES (?, 'seed-room-01', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
        [b.id, b.to, b.from, b.item, b.reason, b.card, b.msg, b.color, b.ribbon, b.x, b.z, b.rot, nowIso]
      );
    }
  } else {
    // Keep seeded demo boxes safely outside the giant tree skirt with soft pastel wraps
    const updates = [
      { id: 'seed-rg-1', color: '#DC2F40', ribbon: 'antique-gold', x: -2.9, z: 2.15, rot: 0.34 },
      { id: 'seed-rg-2', color: '#1D8A4E', ribbon: 'ivory', x: 3.05, z: 2.05, rot: -0.45 },
      { id: 'seed-rg-3', color: '#2B52B8', ribbon: 'antique-gold', x: -2.7, z: -2.35, rot: 0.78 },
      { id: 'seed-rg-4', color: '#F0546E', ribbon: 'ivory', x: 2.85, z: -2.15, rot: -0.82 },
    ];
    for (const u of updates) {
      await db.run(
        `UPDATE room_gifts
         SET box_color = ?, ribbon_color = ?
         WHERE id = ?`,
        [u.color, u.ribbon, u.id]
      );
      await db.run(
        `UPDATE room_gifts
         SET pos_x = ?, pos_z = ?, rotation_y = ?
         WHERE id = ? AND (pos_x * pos_x + pos_z * pos_z) < 7.2`,
        [u.x, u.z, u.rot, u.id]
      );
    }
    const innerBoxes = await db.all<{ id: string; pos_x: number; pos_z: number }>(
      `SELECT id, pos_x, pos_z FROM room_gifts WHERE room_id = 'seed-room-01' AND (pos_x * pos_x + pos_z * pos_z) < 7.0`
    );
    for (const ib of innerBoxes) {
      const ang = Math.atan2(ib.pos_z, ib.pos_x);
      await db.run(`UPDATE room_gifts SET pos_x = ?, pos_z = ? WHERE id = ?`, [
        Number((Math.cos(ang) * 3.4).toFixed(3)),
        Number((Math.sin(ang) * 3.4).toFixed(3)),
        ib.id,
      ]);
    }
  }
}

async function startServer() {
  const db = new SqliteDbAdapter(DB_PATH);
  db.applyMigrations(MIGRATIONS_DIR);
  const storage = new LocalPrivateStorageAdapter(R2_LOCAL_DIR);

  await seedSampleDeliveries(db);

  // Run maintenance sweep on boot and every 6 hours (mirroring Cloudflare Cron Trigger)
  await runScheduledCleanup(db, storage);
  setInterval(() => {
    runScheduledCleanup(db, storage).catch(() => {});
  }, 6 * 3600_000).unref();

  const apiApp = createApiApp({
    db,
    storage,
    config: {
      ownerTokenPepper: OWNER_TOKEN_PEPPER,
      contentKek: CONTENT_KEK,
      appOrigin: APP_ORIGIN,
      publicBaseUrl: PUBLIC_BASE_URL,
      turnstileSiteKey: process.env.TURNSTILE_SITE_KEY || undefined,
      turnstileSecretKey: process.env.TURNSTILE_SECRET_KEY || undefined,
    },
  });

  const app = express();
  app.set('trust proxy', 1);

  // Bridge Express /api/* requests directly into the shared Hono Web Standard Fetch API
  app.use('/api', async (req, res) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || `localhost:${PORT}`;
      const url = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          for (const v of value) headers.append(key, v);
        } else {
          headers.set(key, value);
        }
      }

      let body: Buffer | undefined;
      if (!['GET', 'HEAD'].includes(req.method)) {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        body = Buffer.concat(chunks);
      }

      const webReq = new Request(url, {
        method: req.method,
        headers,
        body: body ? (body as unknown as BodyInit) : undefined,
      });

      const webRes = await apiApp.fetch(webReq);
      res.status(webRes.status);

      webRes.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') {
          res.append('Set-Cookie', value);
        } else {
          res.setHeader(key, value);
        }
      });

      const resBuf = Buffer.from(await webRes.arrayBuffer());
      res.send(resBuf);
    } catch {
      res.status(500).json({ error: { code: 'BRIDGE_ERROR', message: 'Internal server error' } });
    }
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(ROOT, 'dist', 'index.html'));

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT, 'dist');
    app.use(express.static(distDir, { maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Christmas Post Office running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Christmas Post Office server:', err);
  process.exit(1);
});
