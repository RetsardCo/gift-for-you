import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  Check,
  Copy,
  Feather,
  Flag,
  Gift,
  Heart,
  Lock,
  MailOpen,
  Palette,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BOX_WRAP_PRESETS,
  GIFT_ITEM_MAP,
  GIFT_ITEMS_3D,
  type GiftItemId,
  type PhotoFrameStyleId,
} from '../../shared/giftCatalog';
import type { AttachedSong, PaperStyle, RibbonColor, VirtualGift } from '../../shared/types';
import { detectBrowserTimeZone, formatDateInTimeZone, getDefaultChristmasDate } from '../../shared/time';
import {
  BackgroundMusicWidget,
  RecipientCassettePlayer,
} from '../components/BackgroundMusicPlayer';
import { FestiveTopGarland } from '../components/FestiveTopGarland';
import { GiftBoxStudio3D } from '../components/GiftBoxStudio3D';
import { GiftItemShowcase3D } from '../components/GiftItemShowcase3D';
import {
  FramedPolaroidCard,
  PhotoPickerPanel,
  PolaroidLightboxModal,
  type SelectedPhotoDraft,
} from '../components/PolaroidPhotoUI';
import {
  ApiError,
  createInbox,
  createInboxOwnerSession,
  deleteInbox,
  deleteInboxContribution,
  fetchInboxOwnerPhotoBlobUrl,
  fetchOwnerInbox,
  fetchPublicInbox,
  submitInboxContribution,
  updateOwnerInbox,
  uploadInboxContributionPhoto,
  type CreateInboxResponse,
  type OwnerInboxView,
  type PublicInboxView,
} from '../utils/api';
import {
  attachedSongToActiveTrack,
  sharedMusicPlayer,
  useSharedMusicPlayer,
} from '../utils/musicPlayer';
import { Link, useRouter } from '../utils/router';

interface SecretBoxMeta {
  giftItemId?: GiftItemId;
  boxColor: string;
  ribbonColor: RibbonColor;
}

const DEFAULT_SECRET_META: SecretBoxMeta = {
  boxColor: '#5B62B3',
  ribbonColor: 'antique-gold',
};

function parseSecretBoxMeta(virtualGift?: VirtualGift | null): SecretBoxMeta {
  if (!virtualGift?.redeemNote) return DEFAULT_SECRET_META;
  try {
    const parsed = JSON.parse(virtualGift.redeemNote) as Partial<SecretBoxMeta>;
    const validItem =
      parsed.giftItemId && parsed.giftItemId in GIFT_ITEM_MAP
        ? (parsed.giftItemId as GiftItemId)
        : undefined;
    return {
      giftItemId: validItem,
      boxColor: typeof parsed.boxColor === 'string' && parsed.boxColor.startsWith('#') ? parsed.boxColor : '#5B62B3',
      ribbonColor: parsed.ribbonColor || 'antique-gold',
    };
  } catch {
    return DEFAULT_SECRET_META;
  }
}

const RIBBON_OPTIONS: Array<{ id: RibbonColor; name: string; hex: string }> = [
  { id: 'antique-gold', name: 'Champagne', hex: '#D8B15D' },
  { id: 'crimson', name: 'Berry Rose', hex: '#C85868' },
  { id: 'forest', name: 'Sage Pine', hex: '#52856C' },
  { id: 'ivory', name: 'Cream', hex: '#F6EFE4' },
  { id: 'midnight', name: 'Periwinkle', hex: '#595EA8' },
];

const PAPER_STYLES: Array<{ id: PaperStyle; name: string; bgHex: string }> = [
  { id: 'warm-cream', name: 'Warm Cream', bgHex: '#FBF5EC' },
  { id: 'linen-ivory', name: 'Linen Ivory', bgHex: '#F7F3EA' },
  { id: 'winter-parchment', name: 'Parchment', bgHex: '#F2E7D8' },
  { id: 'pine-frost', name: 'Sage Frost', bgHex: '#EDF4F0' },
];

/**
 * Crisp Isometric Indigo "?" Secret Gift Box Illustration (matches Get Secret Boxes hero)
 */
function SecretBoxEmblem({ className = 'h-28 w-28' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={`animate-secret-emblem ${className}`}
      fill="none"
      aria-hidden="true"
    >
      {/* Ground soft ellipse shadow */}
      <ellipse cx="60" cy="106" rx="34" ry="7" fill="#D9CFC6" opacity="0.65" />

      {/* Left box face */}
      <path d="M24 48 L60 66 L60 102 L24 84 Z" fill="#464B8E" />
      {/* Right box face */}
      <path d="M96 48 L60 66 L60 102 L96 84 Z" fill="#353974" />
      {/* Top box face */}
      <path d="M60 30 L96 48 L60 66 L24 48 Z" fill="#5B61AB" />

      {/* Golden satin ribbon — left face vertical */}
      <path d="M38 55 L46 59 L46 95 L38 91 Z" fill="#E8AE44" />
      {/* Golden satin ribbon — top cross bands */}
      <path d="M38 41 L46 37 L82 55 L74 59 Z" fill="#F2BE57" />
      <path d="M74 37 L82 41 L46 59 L38 55 Z" fill="#F6C969" />

      {/* Golden bow loops on top */}
      <path
        d="M59 42 C46 38 35 28 38 19 C41 11 53 16 60 36 Z"
        fill="#E9A83B"
        stroke="#D49027"
        strokeWidth="2"
      />
      <path
        d="M61 42 C74 38 85 28 82 19 C79 11 67 16 60 36 Z"
        fill="#F4BC52"
        stroke="#D49027"
        strokeWidth="2"
      />
      <circle cx="60" cy="39" r="7" fill="#F7C968" stroke="#D49027" strokeWidth="2" />

      {/* Crisp white "?" painted on right isometric face */}
      <g transform="translate(77, 79) skewY(-26)">
        <text
          x="0"
          y="7"
          textAnchor="middle"
          fill="#FFFDFB"
          fontSize="28"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          ?
        </text>
      </g>
    </svg>
  );
}

/**
 * 1. GET SECRET BOXES — CLEAN PASTEL CREATION & EXISTING-LINK ENTRY (`/inbox` or `/secret`)
 */
export function InboxCreatePage() {
  const { navigate } = useRouter();
  const [displayName, setDisplayName] = useState('');
  const [lockForChristmas, setLockForChristmas] = useState(false);
  const [unlockDate, setUnlockDate] = useState(() => getDefaultChristmasDate());
  const [timezone] = useState(() => detectBrowserTimeZone());

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<CreateInboxResponse | null>(null);
  const [copied, setCopied] = useState<'contrib' | 'owner' | null>(null);

  // "I already have a link" quick paste jump
  const [showExistingInput, setShowExistingInput] = useState(false);
  const [existingLink, setExistingLink] = useState('');
  const [existingError, setExistingError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!displayName.trim()) {
      setError('Enter your name to get your secret box link.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await createInbox({
        displayName: displayName.trim(),
        promptMessage: `Pack a secret Christmas gift box for ${displayName.trim()} — write an anonymous letter inside and optionally tuck in 1 3D gift!`,
        themeId: 'classic-red',
        allowAnonymous: true,
        unlockAtUtc: lockForChristmas ? undefined : new Date(Date.now() - 2000).toISOString(),
        unlockLocalDate: lockForChristmas ? unlockDate : undefined,
        unlockLocalTime: lockForChristmas ? '09:00' : undefined,
        timezone,
      });
      setCreated(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create your secret boxes link.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenExistingLink = (e: React.FormEvent) => {
    e.preventDefault();
    setExistingError('');
    const raw = existingLink.trim();
    if (!raw) {
      setExistingError('Paste your secret box owner link (or friend link).');
      return;
    }
    const manageMatch = /\/inbox\/manage\/([a-zA-Z0-9_-]+)(#[^\s]+)?/.exec(raw);
    if (manageMatch) {
      const path = `/inbox/manage/${manageMatch[1]}${manageMatch[2] || ''}`;
      window.location.href = path;
      return;
    }
    const contribMatch = /\/inbox\/([a-zA-Z0-9_-]+)/.exec(raw);
    if (contribMatch) {
      navigate(`/inbox/${contribMatch[1]}`);
      return;
    }
    setExistingError('Could not recognize that link. Paste the full /inbox/manage/... link you saved.');
  };

  const copyUrl = async (url: string, which: 'contrib' | 'owner') => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(which);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // ignore
    }
  };

  if (created) {
    const contribUrl = `${window.location.origin}${created.contributionPath}`;
    const ownerUrl = `${window.location.origin}${created.ownerPath}`;
    return (
      <div className="relative min-h-screen bg-[#F3ECE6] text-[#3A2D28]">
        <FestiveTopGarland />

        <header className="mx-auto flex max-w-[820px] items-center justify-between px-5 pt-[68px] sm:pt-[76px]">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D9CE] bg-[#FFFDFB] px-3.5 py-1.5 text-xs font-medium text-[#5C4D45] shadow-xs hover:bg-[#FAF4EE]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Gift Box Studio
          </button>
          <span className="text-xs font-medium text-[#595EA8]">Secret Boxes Ready</span>
        </header>

        <main className="mx-auto flex max-w-[680px] flex-col items-center px-5 py-8 text-center sm:py-10">
          <SecretBoxEmblem className="h-24 w-24" />
          <h1 className="mt-3 font-display text-2xl font-semibold text-[#3A2D28] sm:text-3xl">
            {displayName}&apos;s secret box link is ready!
          </h1>
          <p className="mt-2 max-w-md text-sm text-[#7D6C63]">
            Share the link below so friends can pack you an anonymous gift box with a letter and an optional 3D gift.
          </p>

          <div className="mt-7 grid w-full gap-4 text-left">
            {/* Public Friend Link */}
            <section className="rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xs">
              <div className="text-xs font-semibold text-[#4C7C65]">1. Share this link with friends</div>
              <p className="mt-0.5 text-xs text-[#7D6C63]">
                Friends arrive at a 3D secret gift box studio — you&apos;ll never see who sent it.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={contribUrl}
                  aria-label="Shareable secret boxes link"
                  className="min-w-0 flex-1 rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2.5 font-mono text-xs text-[#3A2D28]"
                />
                <button
                  type="button"
                  onClick={() => copyUrl(contribUrl, 'contrib')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#4C7C65] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#3F6B56]"
                >
                  {copied === 'contrib' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'contrib' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="mt-3">
                <Link
                  to={created.contributionPath}
                  className="text-xs font-medium text-[#595EA8] underline hover:text-[#444890]"
                >
                  Preview what friends see &rarr;
                </Link>
              </div>
            </section>

            {/* Private Owner Vault Link */}
            <section className="rounded-2xl border border-[#C85868]/30 bg-[#FDF5F6] p-5 shadow-xs">
              <div className="text-xs font-semibold text-[#9E3C4C]">
                2. Your private link to open secret boxes (save this!)
              </div>
              <p className="mt-0.5 text-xs text-[#7D6C63]">
                Only someone with this link can unwrap your secret boxes. Bookmark or copy it now.
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={ownerUrl}
                  aria-label="Private secret boxes vault link"
                  className="min-w-0 flex-1 rounded-xl border border-[#EAD4D7] bg-[#FFFDFB] px-3 py-2.5 font-mono text-xs text-[#3A2D28]"
                />
                <button
                  type="button"
                  onClick={() => copyUrl(ownerUrl, 'owner')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C85868] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#B24757]"
                >
                  {copied === 'owner' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied === 'owner' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={created.ownerPath}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3A2D28] px-4 py-2.5 text-xs font-semibold text-[#FFFDFB] hover:bg-[#524039]"
                >
                  <MailOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Open my secret boxes
                </Link>
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col bg-[#F3ECE6] text-[#3A2D28]">
      <FestiveTopGarland />

      {/* Minimal top-left return button */}
      <header className="mx-auto flex w-full max-w-[960px] items-center justify-between px-5 pt-[68px] sm:pt-[76px]">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D9CE] bg-[#FFFDFB] px-3.5 py-1.5 text-xs font-medium text-[#5C4D45] shadow-xs transition-colors hover:bg-[#FAF4EE]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Gift Box
        </button>
      </header>

      {/* Clean Centered "Get secret boxes" Hero (Matches Reference Screenshot 2!) */}
      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col items-center justify-center px-5 pb-16 pt-4 text-center">
        <SecretBoxEmblem className="h-28 w-28" />

        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-[#2E2521] sm:text-[28px]">
          Get secret boxes
        </h1>

        <p className="mt-2 max-w-[360px] text-sm leading-relaxed text-[#7D6C63]">
          Share your link. Friends pack you a box, and you never see who it&apos;s from.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 w-full rounded-xl border border-[#C85868]/30 bg-[#FFFDFB] px-3.5 py-2 text-xs font-medium text-[#A33D4E]"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleCreate} className="mt-6 flex w-full items-center gap-2.5">
          <label htmlFor="secret-your-name" className="sr-only">
            Your name
          </label>
          <input
            id="secret-your-name"
            type="text"
            maxLength={80}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your name"
            className="h-12 min-w-0 flex-1 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] px-4 text-sm text-[#3A2D28] shadow-xs placeholder:text-[#9D8D83] focus:border-[#D47B87] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="h-12 shrink-0 rounded-2xl bg-[#D88993] px-5 text-sm font-semibold text-[#FFFDFB] shadow-sm transition-colors hover:bg-[#C97580] disabled:opacity-60"
          >
            {submitting ? 'Creating...' : 'Get my link'}
          </button>
        </form>

        <p className="mt-4 text-xs text-[#8A7970]">
          Free, no account. Only you can open your boxes.
        </p>

        {/* Optional subtle Dec 25 lock toggle */}
        <div className="mt-3 flex items-center justify-center gap-2 text-[11px] text-[#8A7970]">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={lockForChristmas}
              onChange={(e) => setLockForChristmas(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#C85868]"
            />
            <span>Keep sealed until Christmas</span>
          </label>
          {lockForChristmas && (
            <input
              type="date"
              aria-label="Unlock date"
              value={unlockDate}
              onChange={(e) => setUnlockDate(e.target.value)}
              className="rounded-lg border border-[#E2D4C8] bg-[#FFFDFB] px-2 py-0.5 text-[11px] text-[#3A2D28]"
            />
          )}
        </div>

        {/* "I already have a link" toggle */}
        <button
          type="button"
          onClick={() => setShowExistingInput((v) => !v)}
          className="mt-5 text-xs font-medium text-[#7D6C63] underline decoration-[#C5B7AD] underline-offset-4 hover:text-[#3A2D28]"
        >
          I already have a link
        </button>

        {showExistingInput && (
          <form
            onSubmit={handleOpenExistingLink}
            className="mt-4 w-full rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-4 text-left shadow-sm"
          >
            <label htmlFor="existing-secret-link" className="block text-xs font-semibold text-[#3A2D28]">
              Paste your saved private link
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="existing-secret-link"
                type="text"
                value={existingLink}
                onChange={(e) => setExistingLink(e.target.value)}
                placeholder="https://.../inbox/manage/..."
                className="min-w-0 flex-1 rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2 font-mono text-xs text-[#3A2D28] focus:border-[#595EA8] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#595EA8] px-3.5 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#494E96]"
              >
                Open
              </button>
            </div>
            {existingError && <p className="mt-1.5 text-[11px] text-[#A33D4E]">{existingError}</p>}
          </form>
        )}
      </main>
    </div>
  );
}

/**
 * 2. FRIEND 3D SECRET BOX PACKER (`/inbox/:publicId`)
 * Friends write a secret letter INSIDE a gift box (always anonymous!) and can optionally tuck in 1 3D gift!
 */
export function InboxContributePage({ publicId }: { publicId: string }) {
  const { navigate } = useRouter();
  const [inbox, setInbox] = useState<PublicInboxView | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Secret box contents: Letter (required) + 1 optional 3D gift + optional 3D Polaroid photo + pastel wrap
  const [messageBody, setMessageBody] = useState('');
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('warm-cream');
  const [selectedGiftId, setSelectedGiftId] = useState<GiftItemId | null>(null);
  const [hoveredGiftId, setHoveredGiftId] = useState<GiftItemId | null>(null);
  const [giftReason, setGiftReason] = useState('');
  const [boxColor, setBoxColor] = useState('#6B74B5');
  const [ribbonColor, setRibbonColor] = useState<RibbonColor>('antique-gold');
  const [photoDraft, setPhotoDraft] = useState<SelectedPhotoDraft | null>(null);
  const [photoFrameStyle, setPhotoFrameStyle] = useState<PhotoFrameStyleId>('starry-night');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);
  const [attachedSong, setAttachedSong] = useState<AttachedSong | null>(null);
  const [musicDrawerOpen, setMusicDrawerOpen] = useState(false);
  const musicPlayer = useSharedMusicPlayer();

  const [activePanel, setActivePanel] = useState<null | 'letter' | 'photo' | 'gift' | 'wrap'>('letter');
  const [isSealed, setIsSealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [sent, setSent] = useState(false);

  const photoUrlRef = useRef<string | null>(null);
  useEffect(() => {
    photoUrlRef.current = photoDraft?.previewUrl ?? null;
  }, [photoDraft]);
  useEffect(() => {
    return () => {
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    };
  }, []);

  const handleSelectPhoto = (next: SelectedPhotoDraft) => {
    setPhotoDraft((prev) => {
      if (prev?.previewUrl && prev.previewUrl !== next.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return next;
    });
  };

  const handleRemovePhoto = () => {
    setPhotoDraft((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setPhotoCaption('');
  };

  useEffect(() => {
    setLoading(true);
    fetchPublicInbox(publicId)
      .then((data) => {
        setInbox(data);
        setLoading(false);
      })
      .catch((err) => {
        setLoadError(err instanceof ApiError ? err.message : 'Secret box link not found.');
        setLoading(false);
      });
  }, [publicId]);

  const hasLetter = messageBody.trim().length > 0;
  const selectedSpec = selectedGiftId ? GIFT_ITEM_MAP[selectedGiftId] : null;
  const hoveredSpec = hoveredGiftId ? GIFT_ITEM_MAP[hoveredGiftId] : null;

  const handleSealSecretBox = async () => {
    setSubmitError('');
    if (!hasLetter) {
      setSubmitError('Write a secret letter to put inside the gift box first.');
      setActivePanel('letter');
      return;
    }

    setSubmitting(true);
    setIsSealed(true);
    try {
      const meta: SecretBoxMeta = {
        giftItemId: selectedGiftId ?? undefined,
        boxColor,
        ribbonColor,
      };
      const virtualGift: VirtualGift = {
        id: crypto.randomUUID(),
        kind: 'keepsake',
        title: selectedSpec ? selectedSpec.name : 'Secret Gift Box',
        description: giftReason.trim(),
        redeemNote: JSON.stringify(meta),
      };

      const created = await submitInboxContribution(publicId, {
        senderName: '',
        isAnonymous: true,
        messageBody: messageBody.trim(),
        paperStyle,
        stampId: 'winter-star',
        virtualGift,
        photoFrameStyle,
        photoCaption: photoCaption.trim(),
        attachedSong: attachedSong ?? undefined,
      });

      if (photoDraft && created.photoUploadToken) {
        await uploadInboxContributionPhoto(
          publicId,
          created.id,
          created.photoUploadToken,
          photoDraft.blob,
          photoDraft.mimeType
        );
      }

      setSent(true);
      setActivePanel(null);
    } catch (err) {
      setIsSealed(false);
      setSubmitError(err instanceof ApiError ? err.message : 'Could not send your secret box.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F3ECE6] text-sm text-[#7D6C63]">
        Opening secret gift box studio...
      </div>
    );
  }

  if (loadError || !inbox) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F3ECE6] px-5 text-center text-[#3A2D28]">
        <FestiveTopGarland />
        <SecretBoxEmblem className="h-24 w-24" />
        <h1 className="mt-3 font-display text-2xl font-semibold">Secret box link unavailable</h1>
        <p className="mt-2 max-w-sm text-sm text-[#7D6C63]">{loadError}</p>
        <Link
          to="/inbox"
          className="mt-6 rounded-2xl bg-[#D88993] px-5 py-2.5 text-sm font-semibold text-[#FFFDFB] hover:bg-[#C97580]"
        >
          Get your own secret boxes
        </Link>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F3ECE6] px-5 text-center text-[#3A2D28]">
        <FestiveTopGarland />
        <SecretBoxEmblem className="h-28 w-28" />
        <span className="mt-2 text-xs font-semibold uppercase tracking-wider text-[#4C7C65]">
          Secret box delivered
        </span>
        <h1 className="mt-2 font-display text-3xl font-semibold text-[#3A2D28]">
          Packed &amp; sent to {inbox.displayName}!
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#7D6C63]">
          Your anonymous letter{selectedSpec ? `, 3D ${selectedSpec.name}` : ''}
          {photoDraft ? ', framed Polaroid photo' : ''}
          {attachedSong ? `, and "${attachedSong.title}" cassette` : ''} are safely tucked inside.
          They&apos;ll never know it came from you.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              setSent(false);
              setIsSealed(false);
              setMessageBody('');
              setSelectedGiftId(null);
              setGiftReason('');
              setAttachedSong(null);
              handleRemovePhoto();
              setActivePanel('letter');
            }}
            className="rounded-2xl border border-[#E2D4C8] bg-[#FFFDFB] px-5 py-2.5 text-xs font-semibold text-[#3A2D28] hover:bg-[#FAF4EE]"
          >
            Send another secret box
          </button>
          <Link
            to="/inbox"
            className="rounded-2xl bg-[#D88993] px-5 py-2.5 text-xs font-semibold text-[#FFFDFB] hover:bg-[#C97580]"
          >
            Get my own secret boxes
          </Link>
        </div>
      </div>
    );
  }

  const isAttachedSongPlaying = Boolean(
    attachedSong &&
      musicPlayer.isPlaying &&
      (musicPlayer.track?.trackId === attachedSong.trackId ||
        (musicPlayer.track?.title === attachedSong.title &&
          musicPlayer.track?.artist === attachedSong.artist))
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#F3ECE6] text-[#3A2D28]">
      {/* Interactive 3D Secret Gift Box Studio */}
      <div className="fixed inset-0 z-0">
        <GiftBoxStudio3D
          selectedGiftId={selectedGiftId}
          hasLetter={hasLetter}
          photoPreviewUrl={photoDraft?.previewUrl ?? null}
          photoFrameStyle={photoFrameStyle}
          photoCaption={photoCaption}
          onInspectPhoto={() => {
            if (photoDraft) setPhotoZoomOpen(true);
          }}
          attachedSong={attachedSong}
          isSongPlaying={isAttachedSongPlaying}
          onInspectSong={() => setMusicDrawerOpen(true)}
          onSelectGift={(id) => setSelectedGiftId((prev) => (prev === id ? null : id))}
          onHoverGift={setHoveredGiftId}
          boxColor={boxColor}
          ribbonColor={ribbonColor}
          cardDesign="midnight-stars"
          toName={inbox.displayName}
          fromName="Secret Friend"
          isSealed={isSealed}
          showSecretPromo={false}
        />
      </div>

      <FestiveTopGarland />

      {/* Top HUD */}
      <header className="pointer-events-none fixed inset-x-0 top-[62px] z-20 flex items-start justify-between px-4 sm:top-[70px] sm:px-7">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#595EA8] text-[#FFFDFB] shadow-xs">
            <Gift className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-base font-semibold leading-tight text-[#3A2D28] sm:text-lg">
              Secret box for {inbox.displayName}
            </h1>
            <p className="text-[11px] text-[#7D6C63] sm:text-xs">
              Always anonymous · Write a letter &amp; optionally add 1 3D gift
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/inbox')}
            className="rounded-full border border-[#E6D9CE] bg-[#FFFDFB] px-3.5 py-1.5 text-xs font-semibold text-[#595EA8] shadow-xs hover:bg-[#FAF4EE]"
          >
            Get my link
          </button>
        </div>
      </header>

      {submitError && (
        <div
          role="alert"
          className="fixed left-1/2 top-24 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#C85868]/30 bg-[#FFFDFB] px-4 py-2 text-xs font-medium text-[#A33D4E] shadow-md"
        >
          <span>{submitError}</span>
          <button type="button" onClick={() => setSubmitError('')} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {!inbox.acceptingContributions && (
        <div className="fixed left-1/2 top-1/2 z-40 w-[min(420px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-6 text-center shadow-xl">
          <Lock className="mx-auto h-7 w-7 text-[#595EA8]" aria-hidden="true" />
          <h2 className="mt-2 font-display text-xl font-semibold">Secret boxes paused</h2>
          <p className="mt-1 text-xs text-[#7D6C63]">
            {inbox.displayName} has paused new secret boxes for now.
          </p>
          <Link
            to="/inbox"
            className="mt-4 inline-block rounded-xl bg-[#D88993] px-4 py-2 text-xs font-semibold text-[#FFFDFB]"
          >
            Start your own secret boxes
          </Link>
        </div>
      )}

      {/* SECRET LETTER PANEL */}
      {inbox.acceptingContributions && activePanel === 'letter' && (
        <div
          role="dialog"
          aria-label="Write your secret letter"
          className="fixed bottom-28 left-1/2 z-30 max-h-[68vh] w-[min(520px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#3A2D28]">
                Write your secret letter
              </h2>
              <p className="text-xs text-[#7D6C63]">
                {inbox.displayName} will never see who sent this box.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close letter editor"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {PAPER_STYLES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPaperStyle(p.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  paperStyle === p.id
                    ? 'border-[#595EA8] bg-[#F2F2FA] text-[#454A8E]'
                    : 'border-[#E6D9CE] bg-[#FAF5F0] text-[#5C4D45]'
                }`}
              >
                <span className="h-2.5 w-2.5 rounded-full border border-black/15" style={{ backgroundColor: p.bgHex }} />
                {p.name}
              </button>
            ))}
          </div>

          <textarea
            id="secret-letter-body"
            aria-label="Secret letter message"
            rows={4}
            maxLength={3000}
            value={messageBody}
            onChange={(e) => setMessageBody(e.target.value)}
            placeholder={`Dear ${inbox.displayName},\n\nSomething I wanted to tell you this Christmas...`}
            className="font-letter-serif mt-3 w-full rounded-xl border border-[#E2D4C8] bg-[#FBF6F0] p-3.5 text-sm leading-relaxed text-[#3A2D28] placeholder:text-[#A39388] focus:border-[#595EA8] focus:outline-none"
          />

          <div className="mt-3 flex items-center justify-between">
            <Link
              to={`/report?type=inbox&id=${encodeURIComponent(publicId)}`}
              className="inline-flex items-center gap-1 text-[11px] text-[#8A7970] hover:underline"
            >
              <Flag className="h-3 w-3" aria-hidden="true" />
              Report
            </Link>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActivePanel('photo')}
                className="rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2 text-xs font-semibold text-[#3A2D28] hover:bg-[#F3E9E0]"
              >
                + Photo
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('gift')}
                className="rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2 text-xs font-semibold text-[#3A2D28] hover:bg-[#F3E9E0]"
              >
                + 3D gift
              </button>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="rounded-xl bg-[#595EA8] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#494E96]"
              >
                Tuck letter in
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OPTIONAL 3D POLAROID PHOTO PANEL */}
      {inbox.acceptingContributions && activePanel === 'photo' && (
        <div
          role="dialog"
          aria-label="Add an optional Polaroid photo to the secret box"
          className="fixed bottom-28 left-1/2 z-30 max-h-[72vh] w-[min(500px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#3A2D28]">
                3D Polaroid Photo <span className="text-xs font-normal text-[#8A7970]">(optional)</span>
              </h2>
              <p className="text-xs text-[#7D6C63]">
                Stands inside the secret box beside your letter. EXIF metadata is stripped automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close photo picker"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4">
            <PhotoPickerPanel
              photo={photoDraft}
              frameStyle={photoFrameStyle}
              caption={photoCaption}
              onSelectPhoto={handleSelectPhoto}
              onRemovePhoto={handleRemovePhoto}
              onChangeFrame={setPhotoFrameStyle}
              onChangeCaption={setPhotoCaption}
              onZoomPreview={() => setPhotoZoomOpen(true)}
            />
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="rounded-xl bg-[#595EA8] px-4 py-2 text-xs font-semibold text-[#FFFDFB]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* OPTIONAL 3D GIFT PANEL */}
      {inbox.acceptingContributions && activePanel === 'gift' && (
        <div
          role="dialog"
          aria-label="Pick an optional 3D gift for the secret box"
          className="fixed bottom-28 left-1/2 z-30 max-h-[68vh] w-[min(560px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#3A2D28]">
                Optional 3D Gift
              </h2>
              <p className="text-xs text-[#7D6C63]">
                Tuck 1 3D gift beside your secret letter (or leave empty for a letter-only box).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close optional gift picker"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {GIFT_ITEMS_3D.map((item) => {
              const active = selectedGiftId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedGiftId(active ? null : item.id)}
                  className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'border-[#595EA8] bg-[#F2F2FA] text-[#454A8E]'
                      : 'border-[#E8DCD2] bg-[#FAF4EE] text-[#3A2D28] hover:border-[#595EA8]/40'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.accentHex }} />
                  <span className="mt-1.5 text-xs font-semibold leading-tight">{item.name}</span>
                </button>
              );
            })}
          </div>

          {selectedSpec && (
            <div className="mt-3.5">
              <label htmlFor="secret-gift-reason" className="block text-xs font-semibold text-[#3A2D28]">
                Why did you pick the {selectedSpec.name}?{' '}
                <span className="font-normal text-[#8A7970]">(optional)</span>
              </label>
              <input
                id="secret-gift-reason"
                type="text"
                maxLength={200}
                value={giftReason}
                onChange={(e) => setGiftReason(e.target.value)}
                placeholder={`e.g., ${selectedSpec.exampleReason}`}
                className="mt-1 w-full rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2 text-sm text-[#3A2D28] focus:border-[#595EA8] focus:outline-none"
              />
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="rounded-xl bg-[#595EA8] px-4 py-2 text-xs font-semibold text-[#FFFDFB]"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* WRAP PANEL */}
      {inbox.acceptingContributions && activePanel === 'wrap' && (
        <div
          role="dialog"
          aria-label="Choose secret box paper and ribbon"
          className="fixed bottom-28 left-1/2 z-30 w-[min(440px,94vw)] -translate-x-1/2 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#3A2D28]">Secret Box Wrap</h2>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close wrap options"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {BOX_WRAP_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setBoxColor(preset.boxHex);
                  setRibbonColor(preset.ribbon);
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                  boxColor === preset.boxHex
                    ? 'border-[#595EA8] bg-[#F2F2FA] text-[#454A8E]'
                    : 'border-[#EAE0D6] bg-[#FAF5F0] text-[#3A2D28]'
                }`}
              >
                <span className="h-4 w-4 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: preset.boxHex }} />
                <span className="truncate">{preset.name}</span>
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {RIBBON_OPTIONS.map((rib) => (
              <button
                key={rib.id}
                type="button"
                onClick={() => setRibbonColor(rib.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                  ribbonColor === rib.id
                    ? 'border-[#3A2D28] bg-[#3A2D28] text-[#FFFDFB]'
                    : 'border-[#EAE0D6] bg-[#FAF5F0] text-[#3A2D28]'
                }`}
              >
                <span className="h-3 w-3 rounded-full border border-black/15" style={{ backgroundColor: rib.hex }} />
                {rib.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* BOTTOM DOCK */}
      {inbox.acceptingContributions && (
        <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-3 sm:bottom-5">
          <p className="mb-2.5 max-w-md rounded-full border border-[#E6D9CE]/80 bg-[#FFFDFB] px-3.5 py-1 text-center text-xs font-medium text-[#6B5B53] shadow-xs">
            {hoveredSpec
              ? `${hoveredSpec.name} — tap to tuck beside your secret letter (optional)`
              : hasLetter
                ? `Secret letter ready${selectedSpec ? ` + ${selectedSpec.name}` : ''}. Tap Seal secret box to send anonymously!`
                : `Write a secret letter for ${inbox.displayName} & optionally tap any 3D gift!`}
          </p>

          <nav
            aria-label="Secret gift box controls"
            className="pointer-events-auto flex items-center gap-1.5 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-1.5 shadow-lg sm:gap-2 sm:p-2"
          >
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'letter' ? null : 'letter')}
              className={`flex min-w-[66px] flex-col items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-medium transition-colors sm:min-w-[78px] ${
                activePanel === 'letter' || hasLetter
                  ? 'bg-[#F2F2FA] text-[#454A8E]'
                  : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
              }`}
            >
              <Feather className="h-4 w-4" aria-hidden="true" />
              <span>{hasLetter ? 'Letter ✓' : 'Letter'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'photo' ? null : 'photo')}
              className={`flex min-w-[54px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[68px] ${
                activePanel === 'photo' || photoDraft
                  ? 'bg-[#FFF3E6] text-[#9A5B1A]'
                  : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
              }`}
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              <span>{photoDraft ? 'Photo ✓' : 'Photo'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'gift' ? null : 'gift')}
              className={`flex min-w-[54px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[72px] ${
                activePanel === 'gift' || selectedGiftId
                  ? 'bg-[#FDF1F3] text-[#A33D4E]'
                  : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
              }`}
            >
              <Heart className="h-4 w-4" aria-hidden="true" />
              <span>{selectedSpec ? selectedSpec.name.split(' ')[0] : 'Gift'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'wrap' ? null : 'wrap')}
              className={`flex min-w-[50px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[64px] ${
                activePanel === 'wrap'
                  ? 'bg-[#FBF3E6] text-[#96682A]'
                  : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
              }`}
            >
              <Palette className="h-4 w-4" aria-hidden="true" />
              <span>Wrap</span>
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSealSecretBox}
              className="flex min-w-[84px] flex-col items-center gap-1 rounded-xl bg-[#595EA8] px-3 py-2 text-[11px] font-semibold text-[#FFFDFB] shadow-xs transition-colors hover:bg-[#494E96] disabled:opacity-60 sm:min-w-[100px]"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Sending...' : 'Seal secret box'}</span>
            </button>
          </nav>
        </div>
      )}

      {/* Bottom-Right Vinyl Launcher & Song Attachment Drawer for Secret Boxes */}
      {inbox.acceptingContributions && (
        <BackgroundMusicWidget
          attachedSong={attachedSong}
          onAttachSong={setAttachedSong}
          externalOpen={musicDrawerOpen}
          onExternalOpenChange={setMusicDrawerOpen}
          attachCtaLabel="Put a song in this secret box"
        />
      )}

      <PolaroidLightboxModal
        open={photoZoomOpen && Boolean(photoDraft)}
        src={photoDraft?.previewUrl ?? null}
        frameStyle={photoFrameStyle}
        caption={photoCaption}
        onClose={() => setPhotoZoomOpen(false)}
      />
    </div>
  );
}

/**
 * Loads an owner-authenticated Secret Box Polaroid via Bearer token (iframe-safe)
 * and renders it inside the sender's chosen Polaroid frame with tap-to-zoom.
 */
function AuthGatedSecretPolaroid({
  publicId,
  photoUrl,
  frameStyle,
  caption,
  onZoom,
}: {
  publicId: string;
  photoUrl: string;
  frameStyle: PhotoFrameStyleId;
  caption: string;
  onZoom: (blobUrl: string) => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);
    setBlobUrl(null);

    fetchInboxOwnerPhotoBlobUrl(publicId, photoUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [publicId, photoUrl]);

  if (failed) return null;
  if (!blobUrl) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-[#E6D9CE] bg-[#FAF5F0] text-xs text-[#7D6C63]">
        Developing secret Polaroid…
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center rounded-2xl border border-[#E6D9CE] bg-[#FAF5F0] p-4">
      <div className="w-full max-w-[240px]">
        <FramedPolaroidCard
          src={blobUrl}
          frameStyle={frameStyle}
          caption={caption}
          alt={caption || 'Secret Polaroid keepsake'}
          onZoom={() => onZoom(blobUrl)}
        />
      </div>
      <p className="mt-2 text-[11px] text-[#7D6C63]">Tap Polaroid to zoom in</p>
    </div>
  );
}

/**
 * 3. OWNER SECRET BOX VAULT (`/inbox/manage/:publicId#<secret>`)
 * Displays received anonymous secret gift boxes as pastel wrapped boxes the owner can unwrap!
 */
export function InboxManagePage({ publicId }: { publicId: string }) {
  const { navigate } = useRouter();
  const [ownerSecret, setOwnerSecret] = useState('');
  const [authed, setAuthed] = useState(false);
  const [authError, setAuthError] = useState('');
  const [inbox, setInbox] = useState<OwnerInboxView | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [openedBoxId, setOpenedBoxId] = useState<string | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{
    src: string;
    frameStyle: PhotoFrameStyleId;
    caption: string;
  } | null>(null);

  const loadInbox = useCallback(async () => {
    const view = await fetchOwnerInbox(publicId);
    setInbox(view);
    setAuthed(true);
  }, [publicId]);

  useEffect(() => {
    return () => {
      sharedMusicPlayer.pause();
    };
  }, []);

  const handleOpenSecretBox = useCallback(
    (c: OwnerInboxView['contributions'][number]) => {
      sharedMusicPlayer.primeForUserGesture();
      setOpenedBoxId(c.id);
      if (!c.sealed && c.attachedSong) {
        void sharedMusicPlayer.playTrack(attachedSongToActiveTrack(c.attachedSong), {
          fromUserGesture: true,
        });
      }
    },
    []
  );

  const handleCloseSecretBox = useCallback(() => {
    setOpenedBoxId(null);
    sharedMusicPlayer.pause();
  }, []);

  useEffect(() => {
    const rawHash = window.location.hash;
    if (rawHash && rawHash.length > 1) {
      const secret = rawHash.slice(1).trim();
      window.history.replaceState({}, '', window.location.pathname + window.location.search);
      createInboxOwnerSession(publicId, secret)
        .then(loadInbox)
        .catch((err) => setAuthError(err instanceof ApiError ? err.message : 'Invalid secret box link.'));
      return;
    }
    loadInbox().catch(() => {});
  }, [publicId, loadInbox]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      await createInboxOwnerSession(publicId, ownerSecret.trim());
      setOwnerSecret('');
      await loadInbox();
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Authentication failed.');
    }
  };

  if (deleted) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F3ECE6] px-5 text-center text-[#3A2D28]">
        <FestiveTopGarland />
        <h1 className="font-display text-3xl font-semibold">Secret box vault deleted</h1>
        <p className="mt-2 text-sm text-[#7D6C63]">All received boxes and settings have been erased.</p>
        <Link
          to="/inbox"
          className="mt-6 rounded-2xl bg-[#D88993] px-5 py-2.5 text-sm font-semibold text-[#FFFDFB]"
        >
          Create a new secret box link
        </Link>
      </div>
    );
  }

  if (!authed || !inbox) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-[#F3ECE6] px-5 text-[#3A2D28]">
        <FestiveTopGarland />
        <div className="w-full max-w-md rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-6 shadow-sm">
          <div className="flex justify-center">
            <SecretBoxEmblem className="h-20 w-20" />
          </div>
          <h1 className="mt-2 text-center font-display text-2xl font-semibold">
            Unlock your secret boxes
          </h1>
          {authError && (
            <p role="alert" className="mt-3 text-center text-xs text-[#A33D4E]">
              {authError}
            </p>
          )}
          <form onSubmit={handleLogin} className="mt-4 space-y-3">
            <label htmlFor="inbox-secret" className="block text-xs font-semibold text-[#3A2D28]">
              Private secret key
            </label>
            <input
              id="inbox-secret"
              type="password"
              value={ownerSecret}
              onChange={(e) => setOwnerSecret(e.target.value)}
              className="w-full rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2.5 font-mono text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-[#595EA8] py-2.5 text-sm font-semibold text-[#FFFDFB] hover:bg-[#494E96]"
            >
              Open my secret boxes
            </button>
          </form>
        </div>
      </div>
    );
  }

  const shareUrl = `${window.location.origin}/inbox/${publicId}`;
  const activeBox = inbox.contributions.find((c) => c.id === openedBoxId) ?? null;
  const activeBoxMeta = activeBox ? parseSecretBoxMeta(activeBox.virtualGift) : null;

  return (
    <div className="relative min-h-screen bg-[#F3ECE6] text-[#3A2D28]">
      <FestiveTopGarland />

      <div className="mx-auto max-w-[960px] px-5 pb-16 pt-14 sm:px-8 sm:pt-12">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D9CE] bg-[#FFFDFB] px-3.5 py-1.5 text-xs font-medium text-[#5C4D45] shadow-xs hover:bg-[#FAF4EE]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Gift Box Studio
          </button>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(shareUrl);
                setCopiedShare(true);
                setTimeout(() => setCopiedShare(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#4C7C65] px-3.5 py-1.5 text-xs font-semibold text-[#FFFDFB] hover:bg-[#3F6B56]"
            >
              {copiedShare ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedShare ? 'Link copied!' : 'Copy share link'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await updateOwnerInbox(publicId, {
                  acceptingContributions: !inbox.acceptingContributions,
                });
                loadInbox();
              }}
              className="rounded-full border border-[#E6D9CE] bg-[#FFFDFB] px-3.5 py-1.5 text-xs font-medium text-[#5C4D45] hover:bg-[#FAF4EE]"
            >
              {inbox.acceptingContributions ? 'Pause incoming' : 'Reopen incoming'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await deleteInbox(publicId);
                setDeleted(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#C85868]/30 bg-[#FDF5F6] px-3 py-1.5 text-xs font-medium text-[#A33D4E] hover:bg-[#F9E6E9]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>

        {/* Vault Heading */}
        <div className="mt-7 flex flex-wrap items-center gap-4 border-b border-[#E5D7CB] pb-6">
          <SecretBoxEmblem className="h-16 w-16 shrink-0" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#595EA8]">
              {inbox.contributionCount} secret {inbox.contributionCount === 1 ? 'box' : 'boxes'} received
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-semibold text-[#3A2D28] sm:text-3xl">
              {inbox.displayName}&apos;s Secret Boxes
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#7D6C63]">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              {inbox.isUnlocked
                ? 'Ready to unwrap — tap any secret box below!'
                : `Sealed until ${formatDateInTimeZone(inbox.unlockAt, inbox.timezone)}`}
            </p>
          </div>
        </div>

        {/* Secret Boxes Shelf */}
        {inbox.contributions.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-10 text-center shadow-xs">
            <p className="font-display text-lg font-semibold text-[#3A2D28]">No secret boxes yet</p>
            <p className="mt-1 text-sm text-[#7D6C63]">
              Share your link with friends so they can pack you an anonymous gift box:
            </p>
            <div className="mx-auto mt-4 flex max-w-md gap-2">
              <input
                type="text"
                readOnly
                value={shareUrl}
                aria-label="Share link for friends"
                className="min-w-0 flex-1 rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2 font-mono text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard?.writeText(shareUrl);
                  setCopiedShare(true);
                  setTimeout(() => setCopiedShare(false), 2000);
                }}
                className="rounded-xl bg-[#D88993] px-4 py-2 text-xs font-semibold text-[#FFFDFB]"
              >
                {copiedShare ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {inbox.contributions.map((c, idx) => {
              const meta = parseSecretBoxMeta(c.virtualGift);
              const giftSpec = meta.giftItemId ? GIFT_ITEM_MAP[meta.giftItemId] : null;
              return (
                <article
                  key={c.id}
                  className="group flex flex-col justify-between rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenSecretBox(c)}
                    className="flex flex-col items-center text-center"
                  >
                    {/* Wrapped Pastel Gift Box Visual */}
                    <div
                      className="relative flex h-24 w-24 items-center justify-center rounded-2xl shadow-inner transition-transform group-hover:scale-105"
                      style={{ backgroundColor: meta.boxColor }}
                    >
                      <span
                        className="absolute inset-y-0 left-1/2 w-3.5 -translate-x-1/2 bg-[#F2D17B]/85"
                        aria-hidden="true"
                      />
                      <span
                        className="absolute inset-x-0 top-1/2 h-3.5 -translate-y-1/2 bg-[#F2D17B]/85"
                        aria-hidden="true"
                      />
                      <span className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[#FFFDFB] text-base font-bold text-[#3A2D28] shadow-xs">
                        {c.sealed ? <Lock className="h-4 w-4 text-[#C85868]" /> : '?'}
                      </span>
                    </div>

                    <div className="mt-4 text-xs font-semibold text-[#595EA8]">
                      Secret Box #{idx + 1}
                    </div>
                    <div className="mt-0.5 font-display text-base font-semibold text-[#3A2D28]">
                      From: {c.isAnonymous ? 'Secret Friend' : c.senderName}
                    </div>
                    <div className="mt-1 text-xs text-[#7D6C63]">
                      {c.sealed
                        ? 'Sealed until Christmas'
                        : [
                            'Secret letter',
                            giftSpec ? `3D ${giftSpec.name}` : null,
                            c.photoUrl ? 'Polaroid' : null,
                            c.attachedSong ? 'Song' : null,
                          ]
                            .filter(Boolean)
                            .join(' + ')}
                    </div>

                    <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#FAF2EA] px-3 py-1 text-[11px] font-semibold text-[#3A2D28]">
                      <MailOpen className="h-3 w-3 text-[#C85868]" aria-hidden="true" />
                      {c.sealed ? 'View seal' : 'Unwrap box'}
                    </span>
                  </button>

                  <div className="mt-4 flex items-center justify-between border-t border-[#EFE5DC] pt-3 text-[11px] text-[#8A7970]">
                    <span>{new Date(c.createdAt).toLocaleDateString()}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteInboxContribution(publicId, c.id);
                        if (openedBoxId === c.id) setOpenedBoxId(null);
                        loadInbox();
                      }}
                      className="inline-flex items-center gap-1 font-medium text-[#A33D4E] hover:underline"
                    >
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* UNWRAPPED SECRET BOX MODAL */}
      {activeBox && activeBoxMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Unwrapped secret gift box"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3A2D28]/45 p-4"
          onClick={handleCloseSecretBox}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-[600px] overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#595EA8]">
                  From: {activeBox.isAnonymous ? "Secret Friend (You'll never know!)" : activeBox.senderName}
                </span>
                <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#3A2D28]">
                  Unwrapped Secret Box
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseSecretBox}
                aria-label="Close secret box"
                className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeBox.sealed ? (
              <div className="mt-5 flex flex-col items-center rounded-2xl border border-[#E6D9CE] bg-[#FAF5F0] p-8 text-center">
                <Lock className="h-8 w-8 text-[#C85868]" aria-hidden="true" />
                <div className="mt-3 font-display text-lg font-semibold">Sealed until Christmas</div>
                <p className="mt-1 text-xs text-[#7D6C63]">
                  Unlocks {formatDateInTimeZone(inbox.unlockAt, inbox.timezone)}.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                {/* Attached Secret Box Song Cassette (plays automatically on unwrap tap) */}
                {activeBox.attachedSong && (
                  <RecipientCassettePlayer
                    song={activeBox.attachedSong}
                    senderName={activeBox.isAnonymous ? 'Secret Friend' : activeBox.senderName}
                    autoPlay={true}
                    compact
                  />
                )}

                {/* Optional 3D Gift Showcase */}
                {activeBoxMeta.giftItemId && (
                  <div className="rounded-2xl border border-[#E6D9CE] bg-[#FAF5F0] p-4 text-center">
                    <GiftItemShowcase3D itemId={activeBoxMeta.giftItemId} className="h-52 w-full" />
                    <div className="mt-2 font-display text-lg font-semibold text-[#3A2D28]">
                      {GIFT_ITEM_MAP[activeBoxMeta.giftItemId]?.name}
                    </div>
                    {activeBox.virtualGift?.description && (
                      <p className="mt-1 text-xs italic text-[#7D6C63]">
                        &ldquo;{activeBox.virtualGift.description}&rdquo;
                      </p>
                    )}
                  </div>
                )}

                {/* Optional Polaroid Photo Keepsake */}
                {activeBox.photoUrl && (
                  <AuthGatedSecretPolaroid
                    publicId={publicId}
                    photoUrl={activeBox.photoUrl}
                    frameStyle={activeBox.photoFrameStyle || 'classic'}
                    caption={activeBox.photoCaption || ''}
                    onZoom={(blobUrl) =>
                      setZoomPhoto({
                        src: blobUrl,
                        frameStyle: activeBox.photoFrameStyle || 'classic',
                        caption: activeBox.photoCaption || '',
                      })
                    }
                  />
                )}

                {/* Anonymous Letter on Stationery */}
                <div className="rounded-2xl border border-[#E6D9CE] bg-[#FBF5EC] p-5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A7162]">
                    Secret Letter
                  </div>
                  <p className="font-letter-serif mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-[#3A2D28]">
                    {activeBox.messageBody}
                  </p>
                  <div className="mt-4 text-right font-display text-xs italic text-[#7D6C63]">
                    — From a secret friend
                  </div>
                </div>
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={handleCloseSecretBox}
                className="rounded-xl bg-[#3A2D28] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#524039]"
              >
                Back to shelf
              </button>
            </div>
          </div>
        </div>
      )}

      <PolaroidLightboxModal
        open={Boolean(zoomPhoto)}
        src={zoomPhoto?.src ?? null}
        frameStyle={zoomPhoto?.frameStyle ?? 'classic'}
        caption={zoomPhoto?.caption ?? ''}
        onClose={() => setZoomPhoto(null)}
      />
    </div>
  );
}
