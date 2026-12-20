import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Save,
  ShieldOff,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  PRODUCT_LIMITS,
  type DeliveryStyle,
  type OwnerGiftView,
  type ThemeId,
} from '../../shared/types';
import {
  COMMON_TIMEZONES,
  formatDateInTimeZone,
  utcIsoToLocalParts,
} from '../../shared/time';
import {
  ApiError,
  createOwnerSession,
  deleteGift,
  deleteGiftMedia,
  fetchOwnerGift,
  publishGift,
  revokeGift,
  updateOwnerGift,
  uploadGiftMedia,
} from '../utils/api';
import { formatBytes, optimizeAndStripExifImage } from '../utils/media';
import { SiteLayout } from '../components/SiteLayout';
import { Link, useRouter } from '../utils/router';

function parseOwnerLink(input: string): { publicId: string; ownerSecret: string } | null {
  const trimmed = input.trim();
  const match = trimmed.match(/\/manage\/([a-zA-Z0-9_-]+)#([a-zA-Z0-9_-]+)/);
  if (match) return { publicId: match[1], ownerSecret: match[2] };
  return null;
}

export function ManagePage({ publicIdParam }: { publicIdParam?: string }) {
  const { navigate } = useRouter();
  const [publicId, setPublicId] = useState(publicIdParam || '');
  const [secretInput, setSecretInput] = useState('');
  const [authStatus, setAuthStatus] = useState<'idle' | 'authenticating' | 'authenticated'>('idle');
  const [authError, setAuthError] = useState('');
  const [gift, setGift] = useState<OwnerGiftView | null>(null);

  // Editable form state
  const [recipientName, setRecipientName] = useState('');
  const [senderName, setSenderName] = useState('');
  const [dedication, setDedication] = useState('');
  const [letterContent, setLetterContent] = useState('');
  const [deliveryStyle, setDeliveryStyle] = useState<DeliveryStyle>('envelope');
  const [themeId, setThemeId] = useState<ThemeId>('classic-red');
  const [unlockDate, setUnlockDate] = useState('');
  const [unlockTime, setUnlockTime] = useState('09:00');
  const [timezone, setTimezone] = useState('UTC');

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletedSuccess, setDeletedSuccess] = useState(false);

  const hydrateGift = useCallback((view: OwnerGiftView) => {
    setGift(view);
    setRecipientName(view.recipientName);
    setSenderName(view.senderName);
    setDedication(view.dedication);
    setLetterContent(view.letterContent);
    setDeliveryStyle(view.deliveryStyle);
    setThemeId(view.themeId);
    setTimezone(view.timezone);
    const local = utcIsoToLocalParts(view.unlockAt, view.timezone);
    setUnlockDate(local.localDate);
    setUnlockTime(local.localTime);
  }, []);

  const loadOwnerDashboard = useCallback(
    async (pid: string) => {
      const view = await fetchOwnerGift(pid);
      hydrateGift(view);
      setAuthStatus('authenticated');
    },
    [hydrateGift]
  );

  // Automatic URL fragment secret exchange & immediate history.replaceState scrub!
  useEffect(() => {
    if (!publicIdParam) return;
    setPublicId(publicIdParam);

    const rawHash = window.location.hash;
    if (rawHash && rawHash.length > 1) {
      const fragmentSecret = rawHash.slice(1).trim();
      // Immediately scrub owner secret from browser address bar & history
      window.history.replaceState({}, '', window.location.pathname + window.location.search);

      setAuthStatus('authenticating');
      setAuthError('');
      createOwnerSession(publicIdParam, fragmentSecret)
        .then(() => loadOwnerDashboard(publicIdParam))
        .catch((err) => {
          setAuthStatus('idle');
          setAuthError(
            err instanceof ApiError ? err.message : 'Invalid owner secret for this delivery.'
          );
        });
      return;
    }

    // Try existing HttpOnly session cookie or in-memory Bearer token
    setAuthStatus('authenticating');
    loadOwnerDashboard(publicIdParam).catch(() => {
      setAuthStatus('idle');
    });
  }, [publicIdParam, loadOwnerDashboard]);

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    let pid = publicId.trim();
    let sec = secretInput.trim();

    // Allow pasting full /manage/<publicId>#<secret> link into either box
    const parsedFromId = parseOwnerLink(pid);
    const parsedFromSec = parseOwnerLink(sec);
    if (parsedFromId) {
      pid = parsedFromId.publicId;
      sec = parsedFromId.ownerSecret;
    } else if (parsedFromSec) {
      pid = parsedFromSec.publicId;
      sec = parsedFromSec.ownerSecret;
    }

    if (!pid || !sec) {
      setAuthError('Enter both your delivery ID and private owner secret (or paste your full private owner link).');
      return;
    }

    setAuthStatus('authenticating');
    try {
      await createOwnerSession(pid, sec);
      setSecretInput('');
      setPublicId(pid);
      await loadOwnerDashboard(pid);
      if (publicIdParam !== pid) {
        navigate(`/manage/${encodeURIComponent(pid)}`, { replace: true });
      }
    } catch (err) {
      setAuthStatus('idle');
      setAuthError(err instanceof ApiError ? err.message : 'Authentication failed.');
    }
  };

  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gift) return;
    setSaving(true);
    setStatusMessage('');
    setActionError('');
    try {
      await updateOwnerGift(gift.publicId, {
        recipientName: recipientName.trim(),
        senderName: senderName.trim(),
        dedication: dedication.trim(),
        letterContent,
        deliveryStyle,
        themeId,
        unlockLocalDate: unlockDate,
        unlockLocalTime: unlockTime,
        timezone,
        expectedVersion: gift.version,
      });
      await loadOwnerDashboard(gift.publicId);
      setStatusMessage('Delivery changes saved.');
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadNewPhoto = async (files: FileList | null) => {
    if (!files || !files[0] || !gift) return;
    setActionError('');
    setStatusMessage('');
    try {
      const processed = await optimizeAndStripExifImage(files[0]);
      await uploadGiftMedia(gift.publicId, processed.blob, 'image', {
        mimeType: processed.mimeType,
        caption: '',
      });
      await loadOwnerDashboard(gift.publicId);
      setStatusMessage('Photo added to private storage.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Photo upload failed.');
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (!gift) return;
    setActionError('');
    try {
      await deleteGiftMedia(gift.publicId, mediaId);
      await loadOwnerDashboard(gift.publicId);
      setStatusMessage('Media deleted permanently from storage.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete media.');
    }
  };

  const handleRevoke = async () => {
    if (!gift) return;
    setActionError('');
    try {
      await revokeGift(gift.publicId);
      await loadOwnerDashboard(gift.publicId);
      setStatusMessage('Recipient access revoked. The delivery link is now blocked.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to revoke delivery.');
    }
  };

  const handleRepublish = async () => {
    if (!gift) return;
    setActionError('');
    try {
      await publishGift(gift.publicId);
      await loadOwnerDashboard(gift.publicId);
      setStatusMessage('Delivery is published and active again.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to publish.');
    }
  };

  const handlePermanentDelete = async () => {
    if (!gift) return;
    setActionError('');
    try {
      await deleteGift(gift.publicId);
      setConfirmDeleteOpen(false);
      setGift(null);
      setDeletedSuccess(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete delivery.');
    }
  };

  if (deletedSuccess) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-lg px-5 py-16 text-center">
          <h1 className="font-display text-3xl font-semibold text-[#1C1917]">
            Delivery permanently deleted
          </h1>
          <p className="mt-3 text-sm text-[#57534E]">
            The letter, schedule, and all private photos and audio files have been removed from
            active storage.
          </p>
          <Link
            to="/create"
            className="mt-6 inline-flex rounded-lg bg-[#8B1E24] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#70161B]"
          >
            Create a new delivery
          </Link>
        </div>
      </SiteLayout>
    );
  }

  // AUTHENTICATION GATE
  if (authStatus !== 'authenticated' || !gift) {
    return (
      <SiteLayout>
        <div className="mx-auto max-w-lg px-5 py-14 sm:px-8">
          <div className="rounded-xl border border-[#1C1917]/12 bg-[#FFFFFF] p-7">
            <div className="flex items-center gap-2 text-xs font-medium text-[#8B1E24]">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Private owner access</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold text-[#1C1917]">
              Manage your Christmas delivery
            </h1>
            <p className="mt-2 text-sm text-[#57534E]">
              Paste your full private owner link or enter your delivery ID and owner secret. A
              recipient link alone can never unlock management controls.
            </p>

            {authError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[#9F1239]/25 bg-[#9F1239]/8 px-4 py-3 text-xs text-[#9F1239]"
              >
                {authError}
              </div>
            )}

            <form onSubmit={handleManualLogin} className="mt-5 space-y-4">
              <div>
                <label htmlFor="owner-public-id" className="block text-xs font-semibold text-[#1C1917]">
                  Delivery ID (or paste full private owner link)
                </label>
                <input
                  id="owner-public-id"
                  type="text"
                  value={publicId}
                  onChange={(e) => setPublicId(e.target.value)}
                  placeholder="Paste /manage/...#... link or delivery ID"
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#1C1917]"
                />
              </div>

              <div>
                <label htmlFor="owner-secret-input" className="block text-xs font-semibold text-[#1C1917]">
                  Private owner secret
                </label>
                <input
                  id="owner-secret-input"
                  type="password"
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder="Enter your 256-bit owner secret"
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#1C1917]"
                />
              </div>

              <button
                type="submit"
                disabled={authStatus === 'authenticating'}
                className="w-full rounded-lg bg-[#8B1E24] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#70161B] disabled:opacity-50"
              >
                {authStatus === 'authenticating' ? 'Verifying secret...' : 'Open owner dashboard'}
              </button>
            </form>
          </div>
        </div>
      </SiteLayout>
    );
  }

  const recipientUrl = `${window.location.origin}/gift/${gift.publicId}`;

  return (
    <SiteLayout>
      <div className="mx-auto max-w-[1060px] px-5 py-10 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1C1917]/10 pb-6">
          <div>
            <p className="text-xs font-medium text-[#8B1E24]">
              Owner dashboard · Status: {gift.status} · Version {gift.version}
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#1C1917]">
              Delivery for {gift.recipientName}
            </h1>
            <p className="mt-1 text-xs text-[#57534E]">
              Opens {formatDateInTimeZone(gift.unlockAt, gift.timezone)} · Opened {gift.openedCount}{' '}
              {gift.openedCount === 1 ? 'time' : 'times'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(recipientUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917]/15 bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EDE3]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Recipient link copied' : 'Copy recipient link'}
            </button>
            <Link
              to={`/gift/${gift.publicId}`}
              className="rounded-lg bg-[#1E4635] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#163528]"
            >
              View recipient page
            </Link>
          </div>
        </div>

        {statusMessage && (
          <div className="mt-5 rounded-lg border border-[#1E4635]/25 bg-[#1E4635]/8 px-4 py-3 text-sm text-[#1E4635]">
            {statusMessage}
          </div>
        )}
        {actionError && (
          <div role="alert" className="mt-5 rounded-lg border border-[#9F1239]/25 bg-[#9F1239]/8 px-4 py-3 text-sm text-[#9F1239]">
            {actionError}
          </div>
        )}

        <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Edit Form */}
          <form
            onSubmit={handleSaveChanges}
            className="space-y-5 rounded-xl border border-[#1C1917]/12 bg-[#FFFFFF] p-6 lg:col-span-7"
          >
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">Edit delivery details</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-recipient" className="block text-xs font-semibold text-[#1C1917]">
                  Recipient name
                </label>
                <input
                  id="edit-recipient"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-sender" className="block text-xs font-semibold text-[#1C1917]">
                  Sender name
                </label>
                <input
                  id="edit-sender"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="edit-dedication" className="block text-xs font-semibold text-[#1C1917]">
                Dedication
              </label>
              <input
                id="edit-dedication"
                type="text"
                value={dedication}
                onChange={(e) => setDedication(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="edit-letter" className="block text-xs font-semibold text-[#1C1917]">
                Letter content ({letterContent.length}/{PRODUCT_LIMITS.MAX_LETTER_CHARS})
              </label>
              <textarea
                id="edit-letter"
                rows={8}
                maxLength={PRODUCT_LIMITS.MAX_LETTER_CHARS}
                value={letterContent}
                onChange={(e) => setLetterContent(e.target.value)}
                className="font-letter-serif mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] p-3 text-sm leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="edit-date" className="block text-xs font-medium text-[#57534E]">
                  Unlock date
                </label>
                <input
                  id="edit-date"
                  type="date"
                  value={unlockDate}
                  onChange={(e) => setUnlockDate(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="edit-time" className="block text-xs font-medium text-[#57534E]">
                  Local time
                </label>
                <input
                  id="edit-time"
                  type="time"
                  value={unlockTime}
                  onChange={(e) => setUnlockTime(e.target.value)}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="edit-tz" className="block text-xs font-medium text-[#57534E]">
                  Timezone
                </label>
                <select
                  id="edit-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs"
                >
                  {Array.from(new Set([...COMMON_TIMEZONES, timezone])).map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1C1917] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#332E2A] disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </form>

          {/* Right Column: Media, Lifecycle Controls & Audit Log */}
          <div className="space-y-6 lg:col-span-5">
            {/* Private Media Manager */}
            <section className="rounded-xl border border-[#1C1917]/12 bg-[#FFFFFF] p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[#1C1917]">
                  Private media ({gift.media.length})
                </h2>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#1C1917]/15 bg-[#FAF7F2] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EFE8DC]">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Add photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      handleUploadNewPhoto(e.target.files);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {gift.media.length === 0 ? (
                <p className="mt-3 text-xs text-[#78716C]">No photos or audio attached yet.</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#1C1917]/10">
                  {gift.media.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div>
                        <span className="font-medium text-[#1C1917]">
                          {m.type === 'image' ? 'Photograph' : 'Voice audio'}
                        </span>
                        <span className="ml-2 text-[#78716C]">{formatBytes(m.byteSize)}</span>
                        {m.caption && <p className="text-[#57534E]">{m.caption}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteMedia(m.id)}
                        className="rounded-md p-1.5 text-[#9F1239] hover:bg-[#9F1239]/10"
                        aria-label={`Remove ${m.type} ${m.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Lifecycle & Danger Zone */}
            <section className="rounded-xl border border-[#8B1E24]/25 bg-[#FAF7F2] p-5">
              <h2 className="font-display text-lg font-semibold text-[#1C1917]">
                Access &amp; lifecycle controls
              </h2>
              <p className="mt-1 text-xs text-[#57534E]">
                Revoking immediately blocks recipient access without erasing your draft. Deleting
                permanently removes the record and all stored media.
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                {gift.status === 'published' ? (
                  <button
                    type="button"
                    onClick={handleRevoke}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#8B1E24]/30 bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#8B1E24] hover:bg-[#8B1E24]/8"
                  >
                    <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoke recipient access
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRepublish}
                    className="rounded-lg bg-[#1E4635] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#163528]"
                  >
                    Publish delivery
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#9F1239] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#881337]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete permanently
                </button>
              </div>
            </section>

            {/* Audit Log */}
            <section className="rounded-xl border border-[#1C1917]/12 bg-[#FFFFFF] p-5">
              <h2 className="font-display text-base font-semibold text-[#1C1917]">
                Owner audit trail
              </h2>
              <ul className="mt-3 space-y-2 text-xs text-[#57534E]">
                {gift.auditEvents.map((ev) => (
                  <li key={ev.id} className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#1C1917]">
                      {ev.eventType.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#78716C]">
                      {new Date(ev.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-[#FAF7F2] p-6 shadow-xl">
            <div className="flex items-center gap-2 text-[#9F1239]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <h3 id="delete-modal-title" className="font-display text-lg font-semibold">
                Delete this delivery permanently?
              </h3>
            </div>
            <p className="mt-2 text-sm text-[#57534E]">
              This immediately deletes your letter, virtual gifts, and every photo or voice
              recording from storage. This cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#1C1917]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePermanentDelete}
                className="rounded-lg bg-[#9F1239] px-4 py-2 text-xs font-medium text-[#FAF7F2]"
              >
                Yes, delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </SiteLayout>
  );
}
