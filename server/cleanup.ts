import type { DbAdapter, StorageAdapter } from './adapters/types';

export interface CleanupSummary {
  expiredGifts: number;
  expiredInboxes: number;
  cleanedOrphanUploads: number;
  purgedIdempotencyKeys: number;
}

/**
 * Scheduled cleanup job invoked by Cloudflare Cron Triggers (`0 *\/6 * * *`)
 * and local maintenance sweeps.
 * - Expires inactive drafts (30 days) and published gifts (90 days after unlock)
 * - Removes private R2 media belonging to expired or deleted gifts
 * - Deletes orphaned upload tickets and their R2 objects after ticket expiration
 * - Expires old Secret Christmas Inboxes and removes their media
 * - Purges expired idempotency records
 */
export async function runScheduledCleanup(
  db: DbAdapter,
  storage: StorageAdapter,
  nowMs: number = Date.now()
): Promise<CleanupSummary> {
  const nowIso = new Date(nowMs).toISOString();
  let expiredGifts = 0;
  let expiredInboxes = 0;
  let cleanedOrphanUploads = 0;

  // 1. Find gifts past expires_at that are still draft or published
  const expiringGifts = await db.all<{ id: string }>(
    `SELECT id FROM gifts WHERE status IN ('draft', 'published') AND expires_at IS NOT NULL AND expires_at <= ?`,
    [nowIso]
  );

  for (const gift of expiringGifts) {
    const mediaRows = await db.all<{ object_key: string }>(
      `SELECT object_key FROM gift_media WHERE gift_id = ?`,
      [gift.id]
    );
    for (const m of mediaRows) {
      await storage.delete(m.object_key);
    }
    await db.run(`DELETE FROM gift_media WHERE gift_id = ?`, [gift.id]);
    await db.run(
      `UPDATE gifts SET status = 'expired', letter_content = '', wrapped_dek = NULL, virtual_gifts_json = '[]', updated_at = ? WHERE id = ?`,
      [nowIso, gift.id]
    );
    expiredGifts++;
  }

  // 2. Clean orphaned upload tickets past expiration
  const orphanTickets = await db.all<{ id: string; object_key: string }>(
    `SELECT id, object_key FROM upload_tickets WHERE status IN ('issued', 'uploaded') AND expires_at <= ?`,
    [nowIso]
  );

  for (const ticket of orphanTickets) {
    await storage.delete(ticket.object_key);
    await db.run(`UPDATE upload_tickets SET status = 'expired' WHERE id = ?`, [ticket.id]);
    cleanedOrphanUploads++;
  }

  // 3. Expire Secret Christmas Inboxes past expires_at
  const expiringInboxes = await db.all<{ id: string }>(
    `SELECT id FROM inboxes WHERE status IN ('active', 'closed') AND expires_at <= ?`,
    [nowIso]
  );
  for (const inbox of expiringInboxes) {
    const contribMedia = await db.all<{ media_object_key: string | null }>(
      `SELECT media_object_key FROM inbox_contributions WHERE inbox_id = ? AND media_object_key IS NOT NULL`,
      [inbox.id]
    );
    for (const c of contribMedia) {
      if (c.media_object_key) {
        await storage.delete(c.media_object_key);
      }
    }
    await db.run(`UPDATE inboxes SET status = 'expired', updated_at = ? WHERE id = ?`, [
      nowIso,
      inbox.id,
    ]);
    expiredInboxes++;
  }

  // 4. Expire Christmas Tree Rooms past expires_at and clean their R2 photos
  const expiringRooms = await db.all<{ id: string }>(
    `SELECT id FROM rooms WHERE status = 'active' AND expires_at <= ?`,
    [nowIso]
  );
  for (const room of expiringRooms) {
    const roomPhotos = await db.all<{ photo_object_key: string | null }>(
      `SELECT photo_object_key FROM room_gifts WHERE room_id = ? AND photo_object_key IS NOT NULL`,
      [room.id]
    );
    for (const p of roomPhotos) {
      if (p.photo_object_key) {
        await storage.delete(p.photo_object_key);
      }
    }
    await db.run(`UPDATE rooms SET status = 'expired', updated_at = ? WHERE id = ?`, [
      nowIso,
      room.id,
    ]);
  }

  // 5. Purge expired idempotency keys
  const purged = await db.run(`DELETE FROM idempotency_keys WHERE expires_at <= ?`, [nowIso]);

  return {
    expiredGifts,
    expiredInboxes,
    cleanedOrphanUploads,
    purgedIdempotencyKeys: purged.changes,
  };
}
