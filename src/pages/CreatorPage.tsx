import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileText,
  Gift,
  Image as ImageIcon,
  Mic,
  Palette,
  Send,
  Share2,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  AMBIENCE_IDS,
  DEFAULT_DECORATION,
  PRODUCT_LIMITS,
  THEME_CATALOG,
  type AmbienceId,
  type DecorationConfig,
  type DeliveryStyle,
  type InkColor,
  type LetterFont,
  type OrnamentId,
  type PaperStyle,
  type RibbonColor,
  type StampId,
  type ThemeId,
  type VirtualGift,
  type WaxSealId,
} from '../../shared/types';
import {
  COMMON_TIMEZONES,
  formatDateInTimeZone,
  getDefaultChristmasDate,
  localDateTimeToUtcIso,
} from '../../shared/time';
import {
  ApiError,
  createGift,
  deleteGiftMedia,
  publishGift,
  reorderGiftMedia,
  updateOwnerGift,
  uploadGiftMedia,
  type CreateGiftResponse,
} from '../utils/api';
import { HolidayAmbienceEngine } from '../utils/audio';
import { formatBytes, formatDuration, optimizeAndStripExifImage } from '../utils/media';
import { generateQrDataUrl, generateShareCardDataUrl } from '../utils/shareCard';
import { GiftViewport } from '../components/GiftViewport';
import { LetterPaper } from '../components/LetterPaper';
import { SiteLayout } from '../components/SiteLayout';
import { Link } from '../utils/router';

type EditorTab = 'delivery' | 'letter' | 'decorate' | 'photos' | 'sound' | 'gifts' | 'preview';

interface LocalPhotoItem {
  localId: string;
  serverMediaId?: string;
  previewUrl: string;
  blob?: Blob;
  mimeType: string;
  byteSize: number;
  caption: string;
  progress: number;
  status: 'queued' | 'uploading' | 'uploaded' | 'error';
  error?: string;
}

interface LocalAudioItem {
  serverMediaId?: string;
  previewUrl: string;
  blob?: Blob;
  mimeType: string;
  byteSize: number;
  durationSeconds: number;
  status: 'queued' | 'uploading' | 'uploaded' | 'error';
}

interface DraftSnapshot {
  recipientName: string;
  senderName: string;
  dedication: string;
  deliveryStyle: DeliveryStyle;
  themeId: ThemeId;
  decoration: DecorationConfig;
  letterContent: string;
  virtualGifts: VirtualGift[];
  unlockLocalDate: string;
  unlockLocalTime: string;
  timezone: string;
}

const DRAFT_STORAGE_KEY = 'cpo_creator_draft_v1';

function detectUserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz || 'Asia/Manila';
  } catch {
    return 'Asia/Manila';
  }
}

function createInitialDraft(): DraftSnapshot {
  const defaultTz = detectUserTimezone();
  const base: DraftSnapshot = {
    recipientName: '',
    senderName: '',
    dedication: '',
    deliveryStyle: 'envelope',
    themeId: 'classic-red',
    decoration: { ...DEFAULT_DECORATION },
    letterContent: '',
    virtualGifts: [],
    unlockLocalDate: getDefaultChristmasDate(),
    unlockLocalTime: '09:00',
    timezone: defaultTz,
  };
  try {
    const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!saved) return base;
    const parsed = JSON.parse(saved) as Partial<DraftSnapshot>;
    return {
      ...base,
      ...parsed,
      decoration: { ...DEFAULT_DECORATION, ...(parsed.decoration ?? {}) },
      virtualGifts: Array.isArray(parsed.virtualGifts) ? parsed.virtualGifts : [],
    };
  } catch {
    return base;
  }
}

export function CreatorPage() {
  const [draft, setDraft] = useState<DraftSnapshot>(createInitialDraft);
  const [activeTab, setActiveTab] = useState<EditorTab>('delivery');
  const [previewSurface, setPreviewSurface] = useState<'package' | 'letter'>('package');
  const [packageOpenPreview, setPackageOpenPreview] = useState(0);
  const [photos, setPhotos] = useState<LocalPhotoItem[]>([]);
  const [audioItem, setAudioItem] = useState<LocalAudioItem | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [formError, setFormError] = useState('');
  const [publishedResult, setPublishedResult] = useState<CreateGiftResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [shareCardUrl, setShareCardUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'recipient' | 'owner' | null>(null);

  // Server draft tracking (created automatically when media is uploaded or on publish)
  const serverDraftRef = useRef<CreateGiftResponse | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [micError, setMicError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Virtual gift editor inputs
  const [vgKind, setVgKind] = useState<'coupon' | 'promise' | 'keepsake'>('coupon');
  const [vgTitle, setVgTitle] = useState('');
  const [vgDescription, setVgDescription] = useState('');
  const [vgRedeemNote, setVgRedeemNote] = useState('');

  // Ambience preview engine
  const ambienceRef = useRef<HolidayAmbienceEngine | null>(null);
  const [ambiencePlaying, setAmbiencePlaying] = useState(false);

  // Autosave text & decoration draft to localStorage
  useEffect(() => {
    if (publishedResult) return;
    const handle = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
        setDraftSavedAt(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
      } catch {
        // ignore quota errors
      }
    }, 350);
    return () => clearTimeout(handle);
  }, [draft, publishedResult]);

  // Warn before accidentally closing tab with unsaved letter
  useEffect(() => {
    if (publishedResult) return;
    const hasContent = draft.letterContent.trim().length > 0 || draft.recipientName.trim().length > 0;
    if (!hasContent) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [draft.letterContent, draft.recipientName, publishedResult]);

  useEffect(() => {
    return () => {
      ambienceRef.current?.stop();
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    };
  }, []);

  // Generate QR code & share card once published
  useEffect(() => {
    if (!publishedResult) return;
    const recipientUrl = `${window.location.origin}${publishedResult.recipientPath}`;
    generateQrDataUrl(recipientUrl).then(setQrDataUrl).catch(() => {});
    generateShareCardDataUrl({
      recipientName: draft.recipientName,
      senderName: draft.senderName,
      unlockAt: publishedResult.unlockAt,
      timezone: publishedResult.timezone,
      recipientUrl,
    })
      .then(setShareCardUrl)
      .catch(() => {});
  }, [publishedResult, draft.recipientName, draft.senderName]);

  const computedUtcPreview = useMemo(() => {
    try {
      const iso = localDateTimeToUtcIso(draft.unlockLocalDate, draft.unlockLocalTime, draft.timezone);
      return {
        iso,
        localFormatted: formatDateInTimeZone(iso, draft.timezone),
        utcFormatted: formatDateInTimeZone(iso, 'UTC'),
        error: null,
      };
    } catch (e) {
      return {
        iso: null,
        localFormatted: '',
        utcFormatted: '',
        error: e instanceof Error ? e.message : 'Invalid schedule',
      };
    }
  }, [draft.unlockLocalDate, draft.unlockLocalTime, draft.timezone]);

  const timezoneOptions = useMemo(() => {
    const list = new Set<string>(COMMON_TIMEZONES);
    if (draft.timezone) list.add(draft.timezone);
    return Array.from(list);
  }, [draft.timezone]);

  const applyTheme = (themeId: ThemeId) => {
    const t = THEME_CATALOG[themeId];
    setDraft((prev) => ({
      ...prev,
      themeId,
      decoration: {
        ...prev.decoration,
        packageColor: t.packageHex,
        ribbonColor: t.ribbon,
        paperStyle: t.paper,
        inkColor: t.ink,
      },
    }));
  };

  const updateDecoration = (patch: Partial<DecorationConfig>) => {
    setDraft((prev) => ({
      ...prev,
      decoration: { ...prev.decoration, ...patch },
    }));
  };

  // Handle selecting photos (resized & EXIF-stripped locally via canvas)
  const handlePhotoSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFormError('');
    const remaining = PRODUCT_LIMITS.MAX_PHOTOS_PER_GIFT - photos.length;
    if (remaining <= 0) {
      setFormError(`You can attach up to ${PRODUCT_LIMITS.MAX_PHOTOS_PER_GIFT} photos per delivery.`);
      return;
    }

    const batch = Array.from(files).slice(0, remaining);
    for (const file of batch) {
      try {
        const processed = await optimizeAndStripExifImage(file);
        const previewUrl = URL.createObjectURL(processed.blob);
        const item: LocalPhotoItem = {
          localId: crypto.randomUUID(),
          previewUrl,
          blob: processed.blob,
          mimeType: processed.mimeType,
          byteSize: processed.blob.size,
          caption: '',
          progress: 0,
          status: 'queued',
        };
        setPhotos((prev) => [...prev, item]);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Could not process image.');
      }
    }
  };

  const movePhoto = (idx: number, dir: -1 | 1) => {
    setPhotos((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removePhoto = async (localId: string) => {
    const target = photos.find((p) => p.localId === localId);
    if (target?.serverMediaId && serverDraftRef.current) {
      try {
        await deleteGiftMedia(serverDraftRef.current.publicId, target.serverMediaId);
      } catch {
        // ignore if already removed
      }
    }
    if (target) URL.revokeObjectURL(target.previewUrl);
    setPhotos((prev) => prev.filter((p) => p.localId !== localId));
  };

  // Voice recording using real browser MediaRecorder
  const startVoiceRecording = async () => {
    setMicError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Voice recording is not supported in this browser. You can upload an MP3 or WAV file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/ogg')
          ? 'audio/ogg'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const previewUrl = URL.createObjectURL(blob);
        setAudioItem({
          previewUrl,
          blob,
          mimeType: (recorder.mimeType || 'audio/webm').split(';')[0],
          byteSize: blob.size,
          durationSeconds: recordingSec || 1,
          status: 'queued',
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((s) => {
          if (s + 1 >= PRODUCT_LIMITS.MAX_AUDIO_DURATION_SECONDS) {
            stopVoiceRecording();
            return PRODUCT_LIMITS.MAX_AUDIO_DURATION_SECONDS;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setMicError('Microphone access was denied or unavailable. Check permissions or upload an audio file.');
    }
  };

  const stopVoiceRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleAudioFileUpload = (files: FileList | null) => {
    if (!files || !files[0]) return;
    setMicError('');
    const file = files[0];
    if (file.size > PRODUCT_LIMITS.MAX_AUDIO_BYTES) {
      setMicError('Audio file exceeds the 10 MB limit.');
      return;
    }
    const cleanMime = file.type.split(';')[0].toLowerCase();
    if (!cleanMime.startsWith('audio/')) {
      setMicError('Please upload an MP3, WAV, OGG, WebM, or M4A audio file.');
      return;
    }
    if (audioItem) URL.revokeObjectURL(audioItem.previewUrl);
    const previewUrl = URL.createObjectURL(file);
    setAudioItem({
      previewUrl,
      blob: file,
      mimeType: cleanMime,
      byteSize: file.size,
      durationSeconds: 0,
      status: 'queued',
    });
  };

  const toggleAmbiencePreview = (mode: AmbienceId) => {
    updateDecoration({ ambienceId: mode });
    if (!ambienceRef.current) ambienceRef.current = new HolidayAmbienceEngine();
    if (mode === 'none') {
      ambienceRef.current.stop();
      setAmbiencePlaying(false);
      return;
    }
    ambienceRef.current.start(mode);
    setAmbiencePlaying(true);
  };

  const addVirtualGift = () => {
    if (!vgTitle.trim()) return;
    if (draft.virtualGifts.length >= PRODUCT_LIMITS.MAX_VIRTUAL_GIFTS) return;
    const item: VirtualGift = {
      id: crypto.randomUUID(),
      kind: vgKind,
      title: vgTitle.trim(),
      description: vgDescription.trim() || 'Redeemable with a smile.',
      redeemNote: vgRedeemNote.trim(),
    };
    setDraft((prev) => ({ ...prev, virtualGifts: [...prev.virtualGifts, item] }));
    setVgTitle('');
    setVgDescription('');
    setVgRedeemNote('');
  };

  const removeVirtualGift = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      virtualGifts: prev.virtualGifts.filter((g) => g.id !== id),
    }));
  };

  // End-to-end real backend publish: create draft -> upload photos/audio to private R2 -> publish!
  const handlePublish = async () => {
    setFormError('');
    if (!draft.recipientName.trim()) {
      setActiveTab('delivery');
      setFormError('Please enter the recipient’s display name.');
      return;
    }
    if (!draft.senderName.trim()) {
      setActiveTab('delivery');
      setFormError('Please enter your display name.');
      return;
    }
    if (!draft.letterContent.trim()) {
      setActiveTab('letter');
      setFormError('Please write your Christmas letter before sealing and publishing.');
      return;
    }
    if (computedUtcPreview.error) {
      setActiveTab('delivery');
      setFormError(computedUtcPreview.error);
      return;
    }

    setIsPublishing(true);
    try {
      // 1. Create or update server draft
      let created = serverDraftRef.current;
      if (!created) {
        created = await createGift(
          {
            recipientName: draft.recipientName.trim(),
            senderName: draft.senderName.trim(),
            dedication: draft.dedication.trim(),
            deliveryStyle: draft.deliveryStyle,
            themeId: draft.themeId,
            decoration: draft.decoration,
            letterContent: draft.letterContent,
            virtualGifts: draft.virtualGifts,
            unlockLocalDate: draft.unlockLocalDate,
            unlockLocalTime: draft.unlockLocalTime,
            timezone: draft.timezone,
            publishNow: false,
          },
          idempotencyKeyRef.current
        );
        serverDraftRef.current = created;
      } else {
        await updateOwnerGift(created.publicId, {
          recipientName: draft.recipientName.trim(),
          senderName: draft.senderName.trim(),
          dedication: draft.dedication.trim(),
          deliveryStyle: draft.deliveryStyle,
          themeId: draft.themeId,
          decoration: draft.decoration,
          letterContent: draft.letterContent,
          virtualGifts: draft.virtualGifts,
          unlockLocalDate: draft.unlockLocalDate,
          unlockLocalTime: draft.unlockLocalTime,
          timezone: draft.timezone,
        });
      }

      // 2. Upload queued photos privately
      const uploadedOrder: Array<{ id: string; displayOrder: number; caption: string }> = [];
      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i];
        if (photo.serverMediaId) {
          uploadedOrder.push({ id: photo.serverMediaId, displayOrder: i, caption: photo.caption });
          continue;
        }
        if (!photo.blob) continue;

        setPhotos((prev) =>
          prev.map((p) => (p.localId === photo.localId ? { ...p, status: 'uploading', progress: 15 } : p))
        );

        const uploaded = await uploadGiftMedia(created.publicId, photo.blob, 'image', {
          mimeType: photo.mimeType,
          caption: photo.caption,
          onProgress: (pct) => {
            setPhotos((prev) =>
              prev.map((p) => (p.localId === photo.localId ? { ...p, progress: pct } : p))
            );
          },
        });

        setPhotos((prev) =>
          prev.map((p) =>
            p.localId === photo.localId
              ? { ...p, serverMediaId: uploaded.id, status: 'uploaded', progress: 100 }
              : p
          )
        );
        uploadedOrder.push({ id: uploaded.id, displayOrder: i, caption: photo.caption });
      }

      if (uploadedOrder.length > 0) {
        await reorderGiftMedia(created.publicId, uploadedOrder);
      }

      // 3. Upload queued voice/audio recording
      if (audioItem && !audioItem.serverMediaId && audioItem.blob) {
        const uploadedAudio = await uploadGiftMedia(created.publicId, audioItem.blob, 'audio', {
          mimeType: audioItem.mimeType,
          durationSeconds: audioItem.durationSeconds,
        });
        setAudioItem((prev) =>
          prev ? { ...prev, serverMediaId: uploadedAudio.id, status: 'uploaded' } : null
        );
      }

      // 4. Publish gift (seals recipient URL)
      const pub = await publishGift(created.publicId);
      ambienceRef.current?.stop();
      setAmbiencePlaying(false);
      localStorage.removeItem(DRAFT_STORAGE_KEY);

      setPublishedResult({
        ...created,
        status: 'published',
        unlockAt: pub.unlockAt,
      });
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not publish your Christmas delivery. Please try again.'
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const copyToClipboard = async (text: string, which: 'recipient' | 'owner') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedKey(which);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const handleWebShare = async (url: string) => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Christmas delivery for ${draft.recipientName}`,
          text: `A little something is waiting for ${draft.recipientName} from ${draft.senderName}.`,
          url,
        });
      } catch {
        // user cancelled share sheet
      }
    } else {
      await copyToClipboard(url, 'recipient');
    }
  };

  // =========================================================================
  // PUBLISHED SUCCESS SCREEN (SEPARATE RECIPIENT + PRIVATE OWNER PANELS)
  // =========================================================================
  if (publishedResult) {
    const recipientUrl = `${window.location.origin}${publishedResult.recipientPath}`;
    const ownerUrl = `${window.location.origin}${publishedResult.ownerPath}`;

    return (
      <SiteLayout>
        <div className="mx-auto max-w-[1000px] px-5 py-12 sm:px-8">
          <div className="border-b border-[#1C1917]/10 pb-6">
            <p className="text-xs font-medium text-[#1E4635]">Sealed &amp; dispatched</p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-[#1C1917] sm:text-4xl">
              Your Christmas delivery for {draft.recipientName} is ready.
            </h1>
            <p className="mt-2 text-sm text-[#57534E]">
              Scheduled to unlock on{' '}
              <strong className="font-semibold text-[#1C1917]">
                {formatDateInTimeZone(publishedResult.unlockAt, publishedResult.timezone)}
              </strong>{' '}
              (server-enforced UTC).
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Panel 1: Recipient Link (Safe to Share) */}
            <section
              aria-labelledby="recipient-link-heading"
              className="rounded-xl border border-[#1E4635]/25 bg-[#FFFFFF] p-6 lg:col-span-7"
            >
              <p className="text-xs font-medium text-[#1E4635]">Share with recipient</p>
              <h2 id="recipient-link-heading" className="mt-1 font-display text-xl font-semibold text-[#1C1917]">
                Recipient delivery link
              </h2>
              <p className="mt-1.5 text-sm text-[#57534E]">
                Send this link to {draft.recipientName}. Before the opening time, they will only see
                the sealed package and live countdown.
              </p>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  readOnly
                  value={recipientUrl}
                  aria-label="Recipient delivery link"
                  className="font-mono-tabular flex-1 rounded-lg border border-[#1C1917]/15 bg-[#FAF7F2] px-3.5 py-2.5 text-xs text-[#1C1917]"
                />
                <button
                  type="button"
                  onClick={() => copyToClipboard(recipientUrl, 'recipient')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E4635] px-4 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#163528] whitespace-nowrap"
                >
                  {copiedKey === 'recipient' ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      Copy link
                    </>
                  )}
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleWebShare(recipientUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917]/15 bg-[#FAF7F2] px-3.5 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#EFE8DC]"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Share
                </button>
                {shareCardUrl && (
                  <a
                    href={shareCardUrl}
                    download={`christmas-delivery-${draft.recipientName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1C1917]/15 bg-[#FAF7F2] px-3.5 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#EFE8DC]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download share card (PNG)
                  </a>
                )}
                <Link
                  to={publishedResult.recipientPath}
                  className="text-xs font-medium text-[#8B1E24] underline underline-offset-4"
                >
                  Open recipient view
                </Link>
              </div>

              {qrDataUrl && (
                <div className="mt-6 flex items-center gap-4 border-t border-[#1C1917]/10 pt-5">
                  <img
                    src={qrDataUrl}
                    alt="QR code for recipient delivery link"
                    className="h-24 w-24 rounded-lg border border-[#1C1917]/10 bg-[#FAF7F2] p-1"
                  />
                  <div className="text-xs leading-relaxed text-[#57534E]">
                    <p className="font-medium text-[#1C1917]">Printable QR code</p>
                    <p className="mt-1">
                      Include the downloaded share card or QR code inside a physical Christmas card
                      or wrapped gift.
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Panel 2: Private Owner Link (Keep Secret — Shown Once Only) */}
            <section
              aria-labelledby="owner-link-heading"
              className="rounded-xl border border-[#8B1E24]/30 bg-[#FAF7F2] p-6 lg:col-span-5"
            >
              <p className="text-xs font-medium text-[#8B1E24]">Private — do not share</p>
              <h2 id="owner-link-heading" className="mt-1 font-display text-xl font-semibold text-[#1C1917]">
                Your private owner link
              </h2>
              <p className="mt-1.5 text-sm text-[#57534E]">
                Save this link in your notes or password manager now. It is the only way to edit,
                revoke, or delete this delivery. Because we store only a cryptographic hash, a lost
                owner secret cannot be recovered.
              </p>

              <div className="mt-4 space-y-2.5">
                <input
                  type="text"
                  readOnly
                  value={ownerUrl}
                  aria-label="Private owner management link"
                  className="font-mono-tabular w-full rounded-lg border border-[#8B1E24]/25 bg-[#FFFFFF] px-3.5 py-2.5 text-xs text-[#1C1917]"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyToClipboard(ownerUrl, 'owner')}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#8B1E24] px-4 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#70161B] whitespace-nowrap"
                  >
                    {copiedKey === 'owner' ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Owner link copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        Copy private owner link
                      </>
                    )}
                  </button>
                  <Link
                    to={publishedResult.ownerPath}
                    className="inline-flex items-center justify-center rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#1C1917] hover:bg-[#F3EDE3] whitespace-nowrap"
                  >
                    Open dashboard
                  </Link>
                </div>
              </div>
            </section>
          </div>
        </div>
      </SiteLayout>
    );
  }

  const tabs: Array<{ id: EditorTab; label: string; icon: typeof FileText }> = [
    { id: 'delivery', label: 'Delivery', icon: CalendarClock },
    { id: 'letter', label: 'Letter', icon: FileText },
    { id: 'decorate', label: 'Decorate', icon: Palette },
    { id: 'photos', label: `Photos (${photos.length}/5)`, icon: ImageIcon },
    { id: 'sound', label: 'Sound', icon: Volume2 },
    { id: 'gifts', label: `Gifts (${draft.virtualGifts.length})`, icon: Gift },
    { id: 'preview', label: 'Review & Seal', icon: Send },
  ];

  return (
    <SiteLayout>
      <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-8 sm:py-8">
        {/* Top studio header bar */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1C1917]/10 pb-5">
          <div>
            <p className="text-xs font-medium text-[#8B1E24]">Post desk editor</p>
            <h1 className="mt-1 font-display text-2xl font-semibold text-[#1C1917] sm:text-3xl">
              Prepare your Christmas delivery
            </h1>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#78716C]">
            {draftSavedAt && <span>Draft saved locally at {draftSavedAt}</span>}
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem(DRAFT_STORAGE_KEY);
                setDraft(createInitialDraft());
                setPhotos([]);
                setAudioItem(null);
              }}
              className="underline underline-offset-4 hover:text-[#1C1917]"
            >
              Reset draft
            </button>
          </div>
        </div>

        {/* Focused editor toolbar */}
        <div
          role="tablist"
          aria-label="Delivery editor sections"
          className="mt-5 flex items-center gap-1.5 overflow-x-auto pb-2"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (tab.id === 'letter') setPreviewSurface('letter');
                  if (tab.id === 'decorate' || tab.id === 'delivery') setPreviewSurface('package');
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#1C1917] text-[#FAF7F2]'
                    : 'bg-[#FFFFFF] text-[#57534E] border border-[#1C1917]/10 hover:bg-[#F3EDE3] hover:text-[#1C1917]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {formError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[#9F1239]/25 bg-[#9F1239]/8 px-4 py-3 text-sm text-[#9F1239]"
          >
            {formError}
          </div>
        )}

        {/* Main 2-column Editor Workspace (Central Live Preview + Settings Side Panel) */}
        <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left / Main Settings Panel */}
          <div className="rounded-xl border border-[#1C1917]/10 bg-[#FFFFFF] p-6 lg:col-span-6">
            {/* TAB 1: DELIVERY STYLE, ADDRESS & SCHEDULE */}
            {activeTab === 'delivery' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                    Delivery style &amp; address label
                  </h2>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Choose how your letter is wrapped and who it is addressed to.
                  </p>
                </div>

                <fieldset>
                  <legend className="text-xs font-semibold text-[#1C1917]">Package format</legend>
                  <div className="mt-2 grid grid-cols-3 gap-2.5">
                    {(
                      [
                        { id: 'envelope', name: 'Classic envelope', desc: 'Wax-sealed cotton paper' },
                        { id: 'parcel', name: 'Wrapped parcel', desc: 'Postal wrap & bow' },
                        { id: 'gift_box', name: 'Gift box', desc: 'Two-piece keepsake box' },
                      ] as const
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, deliveryStyle: s.id }))}
                        className={`rounded-lg border p-3 text-left transition-colors ${
                          draft.deliveryStyle === s.id
                            ? 'border-[#8B1E24] bg-[#8B1E24]/6'
                            : 'border-[#1C1917]/12 bg-[#FAF7F2] hover:bg-[#F3EDE3]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#1C1917]">{s.name}</div>
                        <div className="mt-0.5 text-[11px] text-[#57534E]">{s.desc}</div>
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="recipient-name" className="block text-xs font-semibold text-[#1C1917]">
                      Recipient display name *
                    </label>
                    <input
                      id="recipient-name"
                      type="text"
                      maxLength={80}
                      value={draft.recipientName}
                      onChange={(e) => setDraft((p) => ({ ...p, recipientName: e.target.value }))}
                      placeholder="e.g. Clara Vance"
                      className="mt-1.5 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917]"
                    />
                  </div>
                  <div>
                    <label htmlFor="sender-name" className="block text-xs font-semibold text-[#1C1917]">
                      Your display name *
                    </label>
                    <input
                      id="sender-name"
                      type="text"
                      maxLength={80}
                      value={draft.senderName}
                      onChange={(e) => setDraft((p) => ({ ...p, senderName: e.target.value }))}
                      placeholder="e.g. Arthur Vance"
                      className="mt-1.5 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="dedication-input" className="block text-xs font-semibold text-[#1C1917]">
                    Optional dedication line (revealed after unlock)
                  </label>
                  <input
                    id="dedication-input"
                    type="text"
                    maxLength={180}
                    value={draft.dedication}
                    onChange={(e) => setDraft((p) => ({ ...p, dedication: e.target.value }))}
                    placeholder="e.g. To be opened beside the morning kettle."
                    className="mt-1.5 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#1C1917]"
                  />
                </div>

                {/* Delivery Schedule */}
                <div className="border-t border-[#1C1917]/10 pt-5">
                  <h3 className="font-display text-lg font-semibold text-[#1C1917]">
                    Scheduled opening time
                  </h3>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Defaults to December 25 at 9:00 AM. Converted to UTC and enforced strictly by the
                    server.
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="unlock-date" className="block text-xs font-medium text-[#57534E]">
                        Unlock date
                      </label>
                      <input
                        id="unlock-date"
                        type="date"
                        value={draft.unlockLocalDate}
                        onChange={(e) => setDraft((p) => ({ ...p, unlockLocalDate: e.target.value }))}
                        className="font-mono-tabular mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label htmlFor="unlock-time" className="block text-xs font-medium text-[#57534E]">
                        Local time
                      </label>
                      <input
                        id="unlock-time"
                        type="time"
                        value={draft.unlockLocalTime}
                        onChange={(e) => setDraft((p) => ({ ...p, unlockLocalTime: e.target.value }))}
                        className="font-mono-tabular mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label htmlFor="unlock-tz" className="block text-xs font-medium text-[#57534E]">
                        Timezone (IANA)
                      </label>
                      <select
                        id="unlock-tz"
                        value={draft.timezone}
                        onChange={(e) => setDraft((p) => ({ ...p, timezone: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                      >
                        {timezoneOptions.map((tz) => (
                          <option key={tz} value={tz}>
                            {tz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {computedUtcPreview.iso ? (
                    <div className="mt-3 rounded-lg bg-[#F3EDE3] px-3.5 py-2.5 text-xs text-[#57534E]">
                      <div>
                        <span className="font-semibold text-[#1C1917]">Local release:</span>{' '}
                        {computedUtcPreview.localFormatted}
                      </div>
                      <div className="font-mono-tabular mt-0.5 text-[11px]">
                        Server UTC authority: {computedUtcPreview.utcFormatted}
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-[#9F1239]">{computedUtcPreview.error}</p>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('letter');
                      setPreviewSurface('letter');
                    }}
                    className="rounded-lg bg-[#1C1917] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#332E2A]"
                  >
                    Next: Write your letter
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: LETTER EDITOR */}
            {activeTab === 'letter' && (
              <div className="space-y-5">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                      Write your Christmas letter
                    </h2>
                    <p className="mt-1 text-xs text-[#57534E]">
                      Personal words come first. Use blank lines to separate paragraphs.
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs text-[#78716C]">
                    {draft.letterContent.length.toLocaleString()} / {PRODUCT_LIMITS.MAX_LETTER_CHARS.toLocaleString()}
                  </span>
                </div>

                <div>
                  <label htmlFor="letter-body" className="sr-only">
                    Letter body
                  </label>
                  <textarea
                    id="letter-body"
                    rows={11}
                    maxLength={PRODUCT_LIMITS.MAX_LETTER_CHARS}
                    value={draft.letterContent}
                    onChange={(e) => setDraft((p) => ({ ...p, letterContent: e.target.value }))}
                    placeholder="Dear Clara,&#10;&#10;Thank you for all the quiet warmth you brought into this year..."
                    className="font-letter-serif w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] p-4 text-sm leading-relaxed text-[#1C1917] placeholder:text-[#78716C]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="paper-style" className="block text-xs font-medium text-[#57534E]">
                      Paper stationery
                    </label>
                    <select
                      id="paper-style"
                      value={draft.decoration.paperStyle}
                      onChange={(e) => updateDecoration({ paperStyle: e.target.value as PaperStyle })}
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs text-[#1C1917]"
                    >
                      <option value="warm-cream">Warm Cream</option>
                      <option value="linen-ivory">Linen Ivory</option>
                      <option value="winter-parchment">Winter Parchment</option>
                      <option value="pine-frost">Pine Frost</option>
                      <option value="midnight-velvet">Midnight Velvet</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="letter-font" className="block text-xs font-medium text-[#57534E]">
                      Typography
                    </label>
                    <select
                      id="letter-font"
                      value={draft.decoration.letterFont}
                      onChange={(e) => updateDecoration({ letterFont: e.target.value as LetterFont })}
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs text-[#1C1917]"
                    >
                      <option value="serif">Book Serif (Lora)</option>
                      <option value="editorial">Editorial (Fraunces)</option>
                      <option value="sans">Clean Sans (Jakarta)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ink-color" className="block text-xs font-medium text-[#57534E]">
                      Ink color
                    </label>
                    <select
                      id="ink-color"
                      value={draft.decoration.inkColor}
                      onChange={(e) => updateDecoration({ inkColor: e.target.value as InkColor })}
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-xs text-[#1C1917]"
                    >
                      <option value="charcoal">Charcoal Ink</option>
                      <option value="walnut">Walnut Sepia</option>
                      <option value="pine">Forest Pine</option>
                      <option value="crimson">Burgundy Ink</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="letter-signature" className="block text-xs font-medium text-[#57534E]">
                      Closing signature
                    </label>
                    <input
                      id="letter-signature"
                      type="text"
                      maxLength={80}
                      value={draft.decoration.signature}
                      onChange={(e) => updateDecoration({ signature: e.target.value })}
                      placeholder="e.g. With warmth, Arthur"
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                    />
                  </div>
                  <div>
                    <label htmlFor="letter-date-label" className="block text-xs font-medium text-[#57534E]">
                      Stationery date header
                    </label>
                    <input
                      id="letter-date-label"
                      type="text"
                      maxLength={40}
                      value={draft.decoration.letterDateLabel}
                      onChange={(e) => updateDecoration({ letterDateLabel: e.target.value })}
                      placeholder="December 25"
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('decorate');
                      setPreviewSurface('package');
                    }}
                    className="rounded-lg bg-[#1C1917] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#332E2A]"
                  >
                    Next: Wrap &amp; decorate
                  </button>
                </div>
              </div>
            )}

            {/* TAB 3: WRAP & DECORATE */}
            {activeTab === 'decorate' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                      Wrap &amp; decorate
                    </h2>
                    <p className="mt-1 text-xs text-[#57534E]">
                      Customize every postal detail — updates your 3D &amp; 2D package live.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyTheme('classic-red')}
                    className="text-xs font-medium text-[#57534E] underline underline-offset-4 hover:text-[#1C1917]"
                  >
                    Reset wrap
                  </button>
                </div>

                {/* Curated Themes */}
                <div>
                  <p className="text-xs font-semibold text-[#1C1917]">Curated post office themes</p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(Object.keys(THEME_CATALOG) as ThemeId[]).map((tid) => {
                      const t = THEME_CATALOG[tid];
                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => applyTheme(tid)}
                          className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                            draft.themeId === tid
                              ? 'border-[#8B1E24] bg-[#8B1E24]/6'
                              : 'border-[#1C1917]/12 bg-[#FAF7F2] hover:bg-[#F3EDE3]'
                          }`}
                        >
                          <span
                            className="mt-0.5 h-5 w-5 shrink-0 rounded-full border border-black/15"
                            style={{ backgroundColor: t.packageHex }}
                          />
                          <div>
                            <div className="text-xs font-semibold text-[#1C1917]">{t.name}</div>
                            <div className="mt-0.5 text-[11px] text-[#57534E]">{t.description}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Ribbon, Wax Seal, Stamp, Ornament */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="ribbon-select" className="block text-xs font-medium text-[#57534E]">
                      Satin ribbon
                    </label>
                    <select
                      id="ribbon-select"
                      value={draft.decoration.ribbonColor}
                      onChange={(e) => updateDecoration({ ribbonColor: e.target.value as RibbonColor })}
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                    >
                      <option value="antique-gold">Antique Brass Gold</option>
                      <option value="crimson">Christmas Crimson</option>
                      <option value="forest">Heritage Forest</option>
                      <option value="ivory">Silk Ivory</option>
                      <option value="midnight">Winter Midnight</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="seal-select" className="block text-xs font-medium text-[#57534E]">
                      Wax seal crest
                    </label>
                    <select
                      id="seal-select"
                      value={draft.decoration.waxSeal}
                      onChange={(e) => updateDecoration({ waxSeal: e.target.value as WaxSealId })}
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                    >
                      <option value="pine-sprig">Pine Sprig</option>
                      <option value="north-star">North Star</option>
                      <option value="post-horn">Postmaster Horn</option>
                      <option value="snowflake">Winter Snowflake</option>
                      <option value="monogram">CPO Monogram</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="stamp-select" className="block text-xs font-medium text-[#57534E]">
                      Postage stamp
                    </label>
                    <select
                      id="stamp-select"
                      value={draft.decoration.stampId}
                      onChange={(e) => updateDecoration({ stampId: e.target.value as StampId })}
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                    >
                      <option value="evergreen-pine">Evergreen Pine (Dec 25)</option>
                      <option value="winter-star">Winter North Star</option>
                      <option value="snowy-cabin">Snowy Mountain Cabin</option>
                      <option value="north-post">North Post Special</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ornament-select" className="block text-xs font-medium text-[#57534E]">
                      Tucked ornament
                    </label>
                    <select
                      id="ornament-select"
                      value={draft.decoration.ornamentId}
                      onChange={(e) => updateDecoration({ ornamentId: e.target.value as OrnamentId })}
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                    >
                      <option value="pine-sprig">Fresh Pine &amp; Berry Sprig</option>
                      <option value="brass-bell">Antique Brass Bell</option>
                      <option value="star-charm">Brass Star Charm</option>
                      <option value="dried-orange">Dried Orange Slice</option>
                      <option value="none">No ornament</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="postmark-city" className="block text-xs font-medium text-[#57534E]">
                    Postmark dispatch office
                  </label>
                  <input
                    id="postmark-city"
                    type="text"
                    maxLength={40}
                    value={draft.decoration.postmarkCity}
                    onChange={(e) => updateDecoration({ postmarkCity: e.target.value })}
                    placeholder="North Post Bureau"
                    className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-3 py-2 text-sm text-[#1C1917]"
                  />
                </div>
              </div>
            )}

            {/* TAB 4: PHOTOS (EXIF-STRIPPED & PRIVATE R2 STORAGE) */}
            {activeTab === 'photos' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                    Enclosed photographs
                  </h2>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Attach up to 5 JPEG, PNG, or WebP photos (5 MB max each). Photos are resized,
                    EXIF/GPS stripped in your browser, and stored privately until unlock.
                  </p>
                </div>

                <label
                  htmlFor="photo-file-input"
                  className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#1C1917]/25 bg-[#FAF7F2] p-6 text-center transition-colors hover:bg-[#F3EDE3]"
                >
                  <Upload className="h-5 w-5 text-[#8B1E24]" aria-hidden="true" />
                  <span className="mt-2 text-sm font-medium text-[#1C1917]">
                    Choose photographs ({photos.length}/{PRODUCT_LIMITS.MAX_PHOTOS_PER_GIFT})
                  </span>
                  <span className="mt-0.5 text-xs text-[#78716C]">
                    JPEG, PNG, or WebP · SVG/HTML rejected automatically
                  </span>
                  <input
                    id="photo-file-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={photos.length >= PRODUCT_LIMITS.MAX_PHOTOS_PER_GIFT}
                    onChange={(e) => {
                      handlePhotoSelect(e.target.files);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>

                {photos.length > 0 && (
                  <ul className="space-y-3">
                    {photos.map((photo, idx) => (
                      <li
                        key={photo.localId}
                        className="flex flex-col gap-3 rounded-lg border border-[#1C1917]/12 bg-[#FAF7F2] p-3 sm:flex-row sm:items-center"
                      >
                        <img
                          src={photo.previewUrl}
                          alt={photo.caption || `Uploaded memory ${idx + 1}`}
                          className="h-18 w-24 shrink-0 rounded-md object-cover"
                        />
                        <div className="flex-1 space-y-1.5">
                          <input
                            type="text"
                            maxLength={160}
                            value={photo.caption}
                            onChange={(e) =>
                              setPhotos((prev) =>
                                prev.map((p) =>
                                  p.localId === photo.localId ? { ...p, caption: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Write a short memory caption..."
                            aria-label={`Caption for photo ${idx + 1}`}
                            className="w-full rounded-md border border-[#1C1917]/15 bg-[#FFFFFF] px-2.5 py-1.5 text-xs text-[#1C1917]"
                          />
                          <div className="flex items-center gap-3 text-[11px] text-[#78716C]">
                            <span>{formatBytes(photo.byteSize)}</span>
                            <span>·</span>
                            <span>
                              {photo.status === 'uploading'
                                ? `Uploading ${photo.progress}%`
                                : photo.status === 'uploaded'
                                  ? 'Stored privately'
                                  : 'Ready to upload on seal'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Move photo ${idx + 1} earlier`}
                            className="rounded-md border border-[#1C1917]/15 bg-[#FFFFFF] p-1.5 text-[#1C1917] disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePhoto(idx, 1)}
                            disabled={idx === photos.length - 1}
                            aria-label={`Move photo ${idx + 1} later`}
                            className="rounded-md border border-[#1C1917]/15 bg-[#FFFFFF] p-1.5 text-[#1C1917] disabled:opacity-35"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePhoto(photo.localId)}
                            aria-label={`Remove photo ${idx + 1}`}
                            className="rounded-md border border-[#9F1239]/25 bg-[#FFFFFF] p-1.5 text-[#9F1239] hover:bg-[#9F1239]/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* TAB 5: SOUND (VOICE RECORDING + AUDIO UPLOAD + USER-INITIATED AMBIENCE) */}
            {activeTab === 'sound' && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                    Voice note &amp; room ambience
                  </h2>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Audio never autoplays for your recipient — they press play whenever they are
                    ready.
                  </p>
                </div>

                {/* Voice Recorder */}
                <div className="rounded-xl border border-[#1C1917]/12 bg-[#FAF7F2] p-4">
                  <p className="text-xs font-semibold text-[#1C1917]">
                    Record or upload a personal voice note (max 3 min, 10 MB)
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        onClick={startVoiceRecording}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#8B1E24] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#70161B]"
                      >
                        <Mic className="h-4 w-4" aria-hidden="true" />
                        Record voice note
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopVoiceRecording}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#FAF7F2]"
                      >
                        <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        Stop recording ({formatDuration(recordingSec)})
                      </button>
                    )}

                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#F3EDE3]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Upload audio file
                      <input
                        type="file"
                        accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/webm,audio/mp4"
                        onChange={(e) => {
                          handleAudioFileUpload(e.target.files);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {micError && (
                    <p role="alert" className="mt-2.5 text-xs text-[#9F1239]">
                      {micError}
                    </p>
                  )}

                  {audioItem && (
                    <div className="mt-4 flex flex-col gap-2 rounded-lg border border-[#1C1917]/12 bg-[#FFFFFF] p-3">
                      <div className="flex items-center justify-between text-xs text-[#57534E]">
                        <span>
                          Voice attachment ({formatBytes(audioItem.byteSize)})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(audioItem.previewUrl);
                            setAudioItem(null);
                          }}
                          className="text-[#9F1239] hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                      <audio controls src={audioItem.previewUrl} className="w-full" />
                    </div>
                  )}
                </div>

                {/* Optional synthesized holiday ambience */}
                <div>
                  <p className="text-xs font-semibold text-[#1C1917]">
                    Optional winter room ambience (synthesized, royalty-free)
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'none', label: 'Silent room' },
                        { id: 'fireplace', label: 'Warm hearth crackle' },
                        { id: 'snowfall-chimes', label: 'Winter chimes' },
                        { id: 'winter-music-box', label: 'Gentle music box' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleAmbiencePreview(opt.id)}
                        className={`rounded-lg border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                          draft.decoration.ambienceId === opt.id
                            ? 'border-[#1E4635] bg-[#1E4635] text-[#FAF7F2]'
                            : 'border-[#1C1917]/15 bg-[#FAF7F2] text-[#1C1917] hover:bg-[#F3EDE3]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {ambiencePlaying && (
                    <button
                      type="button"
                      onClick={() => {
                        ambienceRef.current?.stop();
                        setAmbiencePlaying(false);
                      }}
                      className="mt-2 text-xs font-medium text-[#8B1E24] underline underline-offset-4"
                    >
                      Mute ambience preview
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: VIRTUAL GIFTS / COUPONS / PROMISES */}
            {activeTab === 'gifts' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                    Personal coupons &amp; promise cards
                  </h2>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Tuck up to {PRODUCT_LIMITS.MAX_VIRTUAL_GIFTS} thoughtful favors, invitations, or
                    keepsake notes inside the parcel.
                  </p>
                </div>

                <div className="space-y-3 rounded-xl border border-[#1C1917]/12 bg-[#FAF7F2] p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label htmlFor="vg-kind" className="block text-xs font-medium text-[#57534E]">
                        Card type
                      </label>
                      <select
                        id="vg-kind"
                        value={vgKind}
                        onChange={(e) =>
                          setVgKind(e.target.value as 'coupon' | 'promise' | 'keepsake')
                        }
                        className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#1C1917]"
                      >
                        <option value="coupon">Gift Coupon</option>
                        <option value="promise">Promise Card</option>
                        <option value="keepsake">Keepsake Note</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="vg-title" className="block text-xs font-medium text-[#57534E]">
                        Title
                      </label>
                      <input
                        id="vg-title"
                        type="text"
                        maxLength={80}
                        value={vgTitle}
                        onChange={(e) => setVgTitle(e.target.value)}
                        placeholder="e.g. Homemade Gingerbread & Hot Cocoa Night"
                        className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#1C1917]"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="vg-desc" className="block text-xs font-medium text-[#57534E]">
                      Details
                    </label>
                    <input
                      id="vg-desc"
                      type="text"
                      maxLength={260}
                      value={vgDescription}
                      onChange={(e) => setVgDescription(e.target.value)}
                      placeholder="Good for one cozy winter evening of baking and movies, my treat."
                      className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#1C1917]"
                    />
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label htmlFor="vg-redeem" className="block text-xs font-medium text-[#57534E]">
                        Redemption note (optional)
                      </label>
                      <input
                        id="vg-redeem"
                        type="text"
                        maxLength={120}
                        value={vgRedeemNote}
                        onChange={(e) => setVgRedeemNote(e.target.value)}
                        placeholder="Redeemable any weekend in January"
                        className="mt-1 w-full rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-3 py-2 text-xs text-[#1C1917]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={addVirtualGift}
                      disabled={
                        !vgTitle.trim() || draft.virtualGifts.length >= PRODUCT_LIMITS.MAX_VIRTUAL_GIFTS
                      }
                      className="rounded-lg bg-[#1E4635] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#163528] disabled:opacity-40 whitespace-nowrap"
                    >
                      Add card
                    </button>
                  </div>
                </div>

                {draft.virtualGifts.length > 0 && (
                  <ul className="space-y-2.5">
                    {draft.virtualGifts.map((vg) => (
                      <li
                        key={vg.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[#1C1917]/12 bg-[#FFFFFF] p-3.5"
                      >
                        <div>
                          <div className="text-[11px] font-medium uppercase tracking-wide text-[#8B1E24]">
                            {vg.kind}
                          </div>
                          <div className="mt-0.5 font-display text-base font-semibold text-[#1C1917]">
                            {vg.title}
                          </div>
                          <p className="mt-1 text-xs text-[#57534E]">{vg.description}</p>
                          {vg.redeemNote && (
                            <p className="mt-1 text-[11px] text-[#78716C]">{vg.redeemNote}</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeVirtualGift(vg.id)}
                          aria-label={`Remove ${vg.title}`}
                          className="rounded-md p-1.5 text-[#9F1239] hover:bg-[#9F1239]/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* TAB 7: REVIEW & SEAL (PUBLISH) */}
            {activeTab === 'preview' && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1C1917]">
                    Review &amp; seal delivery
                  </h2>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Confirm your recipient details and opening time before sealing this dispatch.
                  </p>
                </div>

                <dl className="divide-y divide-[#1C1917]/10 rounded-xl border border-[#1C1917]/12 bg-[#FAF7F2] px-4 text-sm">
                  <div className="flex justify-between py-3">
                    <dt className="text-[#57534E]">Recipient</dt>
                    <dd className="font-medium text-[#1C1917]">
                      {draft.recipientName || 'Missing recipient name'}
                    </dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-[#57534E]">From</dt>
                    <dd className="font-medium text-[#1C1917]">
                      {draft.senderName || 'Missing sender name'}
                    </dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-[#57534E]">Format &amp; Theme</dt>
                    <dd className="font-medium text-[#1C1917]">
                      {draft.deliveryStyle.replace('_', ' ')} · {THEME_CATALOG[draft.themeId].name}
                    </dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-[#57534E]">Enclosed items</dt>
                    <dd className="font-medium text-[#1C1917]">
                      {draft.letterContent.trim() ? `${draft.letterContent.length} chars letter` : 'No letter yet'} ·{' '}
                      {photos.length} photos · {audioItem ? '1 audio' : 'no audio'} ·{' '}
                      {draft.virtualGifts.length} cards
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 py-3">
                    <dt className="text-[#57534E]">Opens on</dt>
                    <dd className="text-right font-medium text-[#1C1917]">
                      {computedUtcPreview.localFormatted || 'Invalid schedule'}
                    </dd>
                  </div>
                </dl>

                <p className="text-xs leading-relaxed text-[#57534E]">
                  After sealing, you will receive a public recipient link and a separate private
                  owner link. Save your owner link carefully — it is shown once and cannot be
                  recovered if lost. Published deliveries expire 90 days after their unlock date.
                </p>

                <button
                  type="button"
                  disabled={isPublishing}
                  onClick={handlePublish}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B1E24] px-6 py-3.5 text-sm font-semibold text-[#FAF7F2] transition-colors hover:bg-[#70161B] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {isPublishing ? 'Sealing & uploading delivery...' : 'Seal & publish Christmas delivery'}
                </button>
              </div>
            )}
          </div>

          {/* Right / Persistent Live Preview Panel */}
          <div className="space-y-4 lg:sticky lg:top-20 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div className="inline-flex rounded-lg border border-[#1C1917]/12 bg-[#FFFFFF] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewSurface('package')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    previewSurface === 'package'
                      ? 'bg-[#1C1917] text-[#FAF7F2]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Package preview
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSurface('letter')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    previewSurface === 'letter'
                      ? 'bg-[#1C1917] text-[#FAF7F2]'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  Letter preview
                </button>
              </div>

              {previewSurface === 'package' && (
                <button
                  type="button"
                  onClick={() => setPackageOpenPreview((v) => (v > 0.5 ? 0 : 1))}
                  className="text-xs font-medium text-[#8B1E24] underline underline-offset-4"
                >
                  {packageOpenPreview > 0.5 ? 'Close parcel' : 'Test open motion'}
                </button>
              )}
            </div>

            {previewSurface === 'package' ? (
              <div className="overflow-hidden rounded-xl border border-[#1C1917]/12 bg-[#EFE8DC]">
                <GiftViewport
                  deliveryStyle={draft.deliveryStyle}
                  recipientName={draft.recipientName || 'Recipient Name'}
                  senderName={draft.senderName || 'Sender Name'}
                  decoration={draft.decoration}
                  openProgress={packageOpenPreview}
                  interactive
                  onSealClick={() => setPackageOpenPreview((v) => (v > 0.5 ? 0 : 1))}
                  roomMood="desk"
                  className="h-[380px] sm:h-[440px]"
                />
              </div>
            ) : (
              <LetterPaper
                recipientName={draft.recipientName || 'Recipient Name'}
                senderName={draft.senderName || 'Sender Name'}
                dedication={draft.dedication}
                body={draft.letterContent}
                paperStyle={draft.decoration.paperStyle}
                letterFont={draft.decoration.letterFont}
                inkColor={draft.decoration.inkColor}
                signature={draft.decoration.signature}
                letterDateLabel={draft.decoration.letterDateLabel}
                postmarkCity={draft.decoration.postmarkCity}
              />
            )}

            {/* Quick publish CTA always accessible when not on preview tab */}
            {activeTab !== 'preview' && (
              <div className="flex items-center justify-between rounded-xl border border-[#1C1917]/10 bg-[#FFFFFF] px-4 py-3">
                <div className="text-xs text-[#57534E]">
                  Ready to seal for{' '}
                  <strong className="font-semibold text-[#1C1917]">
                    {draft.recipientName || 'your recipient'}
                  </strong>
                  ?
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className="rounded-lg bg-[#8B1E24] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-[#70161B] whitespace-nowrap"
                >
                  Review &amp; seal
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </SiteLayout>
  );
}
