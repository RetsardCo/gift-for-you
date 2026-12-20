import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Feather,
  Gift,
  Heart,
  HelpCircle,
  Lock,
  Mail,
  Palette,
  Sparkles,
  Trees,
  X,
} from 'lucide-react';
import {
  BOX_WRAP_PRESETS,
  GIFT_CARD_DESIGNS,
  GIFT_ITEM_MAP,
  GIFT_ITEMS_3D,
  type GiftCardDesignId,
  type GiftItemId,
  type PhotoFrameStyleId,
} from '../../shared/giftCatalog';
import {
  DEFAULT_DECORATION,
  type AttachedSong,
  type PaperStyle,
  type RibbonColor,
} from '../../shared/types';
import {
  detectBrowserTimeZone,
  getDefaultChristmasDate,
  getPhilippineChristmasCountdown,
} from '../../shared/time';
import { BackgroundMusicWidget } from '../components/BackgroundMusicPlayer';
import { ChristmasGiftCardPreview } from '../components/ChristmasGiftCardPreview';
import { FestiveTopGarland } from '../components/FestiveTopGarland';
import { GiftBoxStudio3D } from '../components/GiftBoxStudio3D';
import {
  PhotoPickerPanel,
  PolaroidLightboxModal,
  type SelectedPhotoDraft,
} from '../components/PolaroidPhotoUI';
import { createGift, publishGift, uploadGiftMedia } from '../utils/api';
import { useSharedMusicPlayer } from '../utils/musicPlayer';
import { useRouter } from '../utils/router';
import { generateQrDataUrl, generateShareCardDataUrl } from '../utils/shareCard';

type ActivePanel = null | 'gift' | 'letter' | 'photo' | 'card' | 'wrap' | 'unlock' | 'sealed';

const RIBBON_OPTIONS: Array<{ id: RibbonColor; name: string; hex: string }> = [
  { id: 'antique-gold', name: 'Gold', hex: '#F5BE38' },
  { id: 'crimson', name: 'Festive Red', hex: '#DC2638' },
  { id: 'forest', name: 'Emerald', hex: '#1A8248' },
  { id: 'ivory', name: 'Cream', hex: '#FFFAF0' },
  { id: 'midnight', name: 'Royal Blue', hex: '#294CA8' },
];

const PAPER_STYLES: Array<{ id: PaperStyle; name: string; bgHex: string }> = [
  { id: 'warm-cream', name: 'Warm Cream', bgHex: '#FBF5EC' },
  { id: 'linen-ivory', name: 'Linen Ivory', bgHex: '#F7F3EA' },
  { id: 'winter-parchment', name: 'Parchment', bgHex: '#F2E7D8' },
  { id: 'pine-frost', name: 'Sage Frost', bgHex: '#EDF4F0' },
];

export function BoxStudioPage() {
  const { navigate } = useRouter();

  // Strictly 1 3D gift inside the box at a time (optional if user writes a letter)
  const [selectedGiftId, setSelectedGiftId] = useState<GiftItemId | null>(null);
  const [hoveredGiftId, setHoveredGiftId] = useState<GiftItemId | null>(null);
  const [giftReason, setGiftReason] = useState('');

  // Optional heartfelt Letter placed INSIDE the gift box together with the 3D gift
  const [letterBody, setLetterBody] = useState('');
  const [paperStyle, setPaperStyle] = useState<PaperStyle>('warm-cream');
  const [signature, setSignature] = useState('');

  // Optional 3D Polaroid Photo placed INSIDE the gift box (stored on Cloudflare R2)
  const [photoDraft, setPhotoDraft] = useState<SelectedPhotoDraft | null>(null);
  const [photoFrameStyle, setPhotoFrameStyle] = useState<PhotoFrameStyleId>('starry-night');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoZoomOpen, setPhotoZoomOpen] = useState(false);

  // Christmas Gift Card (strictly Design + To: + From: — NO holiday note on the card!)
  const [cardDesign, setCardDesign] = useState<GiftCardDesignId>('crimson-holly');
  const [toName, setToName] = useState('');
  const [fromName, setFromName] = useState('');

  // Lively festive box wrap & ribbon
  const [boxColor, setBoxColor] = useState<string>('#DC2F40');
  const [ribbonColor, setRibbonColor] = useState<RibbonColor>('antique-gold');

  // Unlock schedule (open right away OR server-locked until Dec 25!)
  const [openImmediately, setOpenImmediately] = useState(true);
  const [unlockDate, setUnlockDate] = useState(() => getDefaultChristmasDate());
  const [unlockTime, setUnlockTime] = useState('09:00');
  const [timezone] = useState(() => detectBrowserTimeZone());

  // UI overlays & seal state
  const [activePanel, setActivePanel] = useState<ActivePanel>(null);
  const [isSealed, setIsSealed] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Published result
  const [published, setPublished] = useState<{
    publicId: string;
    recipientUrl: string;
    ownerUrl: string;
    unlockAt: string;
    qrDataUrl: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'recipient' | 'owner' | null>(null);

  // Optional Background Song tucked inside the gift box as a 3D Wind-Up Holiday Music Box
  const [attachedSong, setAttachedSong] = useState<AttachedSong | null>(null);
  const [musicDrawerOpen, setMusicDrawerOpen] = useState(false);
  const [secretBubbleHovered, setSecretBubbleHovered] = useState(false);
  const secretBubbleAnchorRef = useRef<HTMLDivElement | null>(null);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const musicPlayer = useSharedMusicPlayer();

  const handleSecretBubbleProject = useCallback(
    (pos: { x: number; y: number; visible: boolean }) => {
      const el = secretBubbleAnchorRef.current;
      if (!el) return;
      el.style.transform = `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.style.opacity = pos.visible ? '1' : '0';
      el.dataset.projectedX = pos.x.toFixed(1);
      el.dataset.projectedY = pos.y.toFixed(1);
      el.dataset.visible = pos.visible ? 'true' : 'false';
      const btn = el.firstElementChild as HTMLElement | null;
      if (btn) {
        btn.style.pointerEvents = pos.visible ? 'auto' : 'none';
      }
    },
    []
  );

  // Live Philippine Standard Time (Asia/Manila) Christmas countdown refreshed every 60s
  const [phNowMs, setPhNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setPhNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const paskoCountdown = useMemo(() => getPhilippineChristmasCountdown(phNowMs), [phNowMs]);
  const hasLetter = letterBody.trim().length > 0;

  const photoPreviewUrlRef = useRef<string | null>(null);
  useEffect(() => {
    photoPreviewUrlRef.current = photoDraft?.previewUrl ?? null;
  }, [photoDraft]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrlRef.current) {
        URL.revokeObjectURL(photoPreviewUrlRef.current);
      }
    };
  }, []);

  const handleSelectPhotoDraft = (next: SelectedPhotoDraft) => {
    setPhotoDraft((prev) => {
      if (prev?.previewUrl && prev.previewUrl !== next.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return next;
    });
  };

  const handleRemovePhotoDraft = () => {
    setPhotoDraft((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setPhotoCaption('');
  };

  const handleSelectGift = (itemId: GiftItemId) => {
    setErrorMsg(null);
    setSelectedGiftId((prev) => (prev === itemId ? prev : itemId));
  };

  const handleSealAndPublish = async () => {
    setErrorMsg(null);
    if (!selectedGiftId && !hasLetter && !photoDraft && !attachedSong) {
      setErrorMsg('Pick 1 3D gift, add a Polaroid photo, attach a song, or write a letter to place inside your gift box first.');
      setActivePanel('gift');
      return;
    }
    if (!toName.trim() || !fromName.trim()) {
      setErrorMsg('Add both To: and From: names on your Christmas gift card before sealing.');
      setActivePanel('card');
      return;
    }

    setPublishing(true);
    setIsSealed(true);
    try {
      const giftSpec = selectedGiftId ? GIFT_ITEM_MAP[selectedGiftId] : null;
      const created = await createGift({
        recipientName: toName.trim(),
        senderName: fromName.trim(),
        dedication:
          giftReason.trim() ||
          (giftSpec
            ? `Includes a 3D ${giftSpec.name}`
            : photoDraft
              ? 'Includes a framed Polaroid keepsake inside'
              : attachedSong
                ? `Includes "${attachedSong.title}" holiday music box inside`
                : 'A handwritten Pasko letter inside'),
        deliveryStyle: 'gift_box',
        themeId: 'classic-red',
        decoration: {
          ...DEFAULT_DECORATION,
          paperStyle,
          packageColor: boxColor,
          ribbonColor,
          giftItemId: selectedGiftId ?? undefined,
          giftReason: giftReason.trim(),
          giftCardDesign: cardDesign,
          photoFrameStyle,
          attachedSong: attachedSong ?? undefined,
          ambienceId: 'winter-music-box',
          signature: signature.trim() || `With love, ${fromName.trim()}`,
          letterDateLabel: 'December 25',
        },
        letterContent: letterBody.trim(),
        virtualGifts: [],
        unlockAtUtc: openImmediately ? new Date(Date.now() - 2000).toISOString() : undefined,
        unlockLocalDate: openImmediately ? undefined : unlockDate,
        unlockLocalTime: openImmediately ? undefined : unlockTime,
        timezone,
        publishNow: !photoDraft,
      });

      if (photoDraft) {
        await uploadGiftMedia(created.publicId, photoDraft.blob, 'image', {
          mimeType: photoDraft.mimeType,
          caption: photoCaption.trim(),
        });
        await publishGift(created.publicId);
      }

      const origin = window.location.origin;
      const recipientUrl = `${origin}${created.recipientPath}`;
      const ownerUrl = `${origin}${created.ownerPath}`;
      const qrDataUrl = await generateQrDataUrl(recipientUrl);

      setPublished({
        publicId: created.publicId,
        recipientUrl,
        ownerUrl,
        unlockAt: created.unlockAt,
        qrDataUrl,
      });
      setActivePanel('sealed');
    } catch (err) {
      setIsSealed(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to seal your gift box right now.');
    } finally {
      setPublishing(false);
    }
  };

  const copyText = async (text: string, key: 'recipient' | 'owner') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadShareCard = async () => {
    if (!published) return;
    const dataUrl = await generateShareCardDataUrl({
      recipientName: toName.trim(),
      senderName: fromName.trim(),
      unlockAt: published.unlockAt,
      timezone,
      recipientUrl: published.recipientUrl,
    });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `christmas-gift-box-${toName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'delivery'}.png`;
    a.click();
  };

  const selectedSpec = selectedGiftId ? GIFT_ITEM_MAP[selectedGiftId] : null;
  const hoveredSpec = hoveredGiftId ? GIFT_ITEM_MAP[hoveredGiftId] : null;

  const songSuffix = attachedSong ? ` + "${attachedSong.title}" music box` : '';
  const isAttachedSongPlaying = Boolean(
    attachedSong &&
      musicPlayer.isPlaying &&
      (musicPlayer.track?.trackId === attachedSong.trackId ||
        (musicPlayer.track?.title === attachedSong.title &&
          musicPlayer.track?.artist === attachedSong.artist))
  );

  const statusPrompt = hoveredSpec
    ? `${hoveredSpec.name} — tap to place inside your gift box`
    : selectedSpec && photoDraft
      ? `${selectedSpec.name} + your 3D Polaroid${hasLetter ? ' & letter' : ''}${songSuffix} are tucked inside.`
      : selectedSpec && hasLetter
        ? `${selectedSpec.name} + your sealed letter${songSuffix} are tucked inside. Add a Photo or seal it!`
        : photoDraft
          ? `Your 3D Polaroid${songSuffix} stands inside the box (tap it to zoom). Add 1 3D gift, a letter, or seal it!`
          : selectedSpec
            ? `${selectedSpec.name}${songSuffix} is inside (1 gift max). Add a photo, letter, song, or card.`
            : hasLetter
              ? `Your sealed letter${songSuffix} is inside the box. Optionally add 1 3D gift or a Polaroid photo!`
              : attachedSong
                ? `"${attachedSong.title}" music box is tucked inside! Add 1 3D gift, a letter, or seal it.`
                : 'Tap 1 3D gift below to watch it glide inside — or tuck in a Polaroid photo, song & letter.';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#F3ECE6] text-[#3A2D28]">
      {/* Full-Viewport Interactive Soft Pastel 3D Canvas */}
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
          secretPromoHovered={secretBubbleHovered}
          onInspectSong={() => setMusicDrawerOpen(true)}
          onEditCard={() => setActivePanel('card')}
          onSecretBubbleProject={handleSecretBubbleProject}
          onSelectGift={handleSelectGift}
          onHoverGift={setHoveredGiftId}
          onOpenSecretBoxes={() => navigate('/inbox')}
          boxColor={boxColor}
          ribbonColor={ribbonColor}
          cardDesign={cardDesign}
          toName={toName}
          fromName={fromName}
          isSealed={isSealed}
          showSecretPromo={true}
        />
      </div>

      {/* Pinoy Pasko Christmas Lights & Parols Header */}
      <FestiveTopGarland />

      {/* Minimal Top HUD */}
      <header className="pointer-events-none fixed inset-x-0 top-[62px] z-20 flex items-center justify-between gap-2 px-3 sm:top-[70px] sm:items-start sm:px-7">
        <div className="pointer-events-auto flex shrink-0 items-center gap-2 sm:gap-2.5">
          {!logoImgFailed ? (
            <img
              src="/assets/aistudio/6f2c9b3c-a5bc-4a19-afde-b5b0944e4103_7bbac2ae.webp"
              alt="Gift For You"
              onError={() => setLogoImgFailed(true)}
              className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_4px_10px_rgba(80,30,24,0.18)] sm:h-12 sm:w-12"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DC2F40] text-[#FFFDFB] shadow-xs sm:h-10 sm:w-10">
              <Gift className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="whitespace-nowrap font-display text-[15px] font-semibold leading-tight text-[#3A2D28] sm:text-xl">
              Gift For You
            </h1>
            <p className="hidden text-[11px] text-[#7D6C63] sm:block sm:text-xs">
              A 3D gift, letter &amp; music box, wrapped with care.
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            data-testid="ph-pasko-countdown"
            title={paskoCountdown.detailLabel}
            className="hidden items-center gap-1.5 rounded-full border border-[#E6D9CE] bg-[#FFFDFB] px-3.5 py-1.5 text-xs font-medium text-[#4D3F38] shadow-xs md:inline-flex"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#D8A94B]" aria-hidden="true" />
            <span className="font-mono-tabular whitespace-nowrap">
              <strong className="font-semibold text-[#2E2420]">{paskoCountdown.primaryValue}</strong>
              {paskoCountdown.suffixLabel ? ` ${paskoCountdown.suffixLabel}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/inbox')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#595EA8]/25 bg-[#F2F2FA] px-2.5 py-1.5 text-[11px] font-semibold text-[#474B91] shadow-xs transition-colors hover:bg-[#E7E7F6] sm:px-3 sm:text-xs lg:hidden"
          >
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Secret</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/room/demo-christmas-tree')}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#4C7C65]/20 bg-[#4C7C65] px-2.5 py-1.5 text-[11px] font-semibold text-[#FFFDFB] shadow-xs transition-colors hover:bg-[#3F6B56] sm:gap-1.5 sm:px-3.5 sm:text-xs"
          >
            <Trees className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tree Room</span>
          </button>
        </div>
      </header>

      {/* 3D-Anchored Floating Speech Bubble locked directly above the Right-Side 3D Indigo "?" Secret Box */}
      <div
        ref={secretBubbleAnchorRef}
        data-testid="secret-boxes-anchor"
        style={{
          opacity: 0,
          transform: 'translate3d(-9999px, -9999px, 0) translate(-50%, -100%)',
        }}
        className="pointer-events-none fixed left-0 top-0 z-10 hidden transition-opacity duration-200 will-change-transform md:block"
      >
        <button
          type="button"
          onClick={() => navigate('/inbox')}
          onMouseEnter={() => setSecretBubbleHovered(true)}
          onMouseLeave={() => setSecretBubbleHovered(false)}
          onFocus={() => setSecretBubbleHovered(true)}
          onBlur={() => setSecretBubbleHovered(false)}
          data-testid="secret-boxes-bubble"
          className="animate-secret-bubble pointer-events-auto relative cursor-pointer whitespace-nowrap rounded-2xl border border-[#E6DCD3] bg-[#FFFDFB] px-4 py-2.5 text-center shadow-[0_10px_24px_rgba(59,64,153,0.14)] transition-colors hover:border-[#595EA8]/45 hover:bg-[#FBFBFF]"
        >
          <div className="text-xs font-semibold text-[#2E2623]">Get secret boxes</div>
          <div className="mt-0.5 text-[11px] text-[#7D6C63]">
            From who? You&apos;ll never know.
          </div>
          <span
            className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-[#E6DCD3] bg-[#FFFDFB]"
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Inline Validation Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="fixed left-1/2 top-24 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#C85868]/30 bg-[#FFFDFB] px-4 py-2.5 text-xs font-medium text-[#A33D4E] shadow-md"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss message"
            className="rounded p-0.5 text-[#8A7970] hover:text-[#3A2D28]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FLOATING POPOVER SHEETS (SOLID WARM WHITE — NO BACKDROP-BLUR OVER 3D) */}
      {/* ===================================================================== */}

      {/* 1. PICK 1 3D GIFT + OPTIONAL "WHY I CHOSE THIS GIFT" */}
      {activePanel === 'gift' && (
        <div
          role="dialog"
          aria-label="Choose 1 3D gift and why you chose it"
          className="fixed bottom-28 left-1/2 z-30 max-h-[72vh] w-[min(560px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#3A2D28]">
                Choose 1 3D Gift <span className="text-xs font-normal text-[#8A7970]">(optional if writing a letter)</span>
              </h2>
              <p className="text-xs text-[#7D6C63]">
                1 gift fits inside each box. Tap any model to watch it glide in!
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close gift picker"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8] hover:text-[#3A2D28]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {GIFT_ITEMS_3D.map((item) => {
              const active = selectedGiftId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectGift(item.id)}
                  className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'border-[#C85868] bg-[#FDF1F3] text-[#9E3C4C]'
                      : 'border-[#E8DCD2] bg-[#FAF4EE] text-[#3A2D28] hover:border-[#C85868]/40'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: item.accentHex }}
                    aria-hidden="true"
                  />
                  <span className="mt-1.5 text-xs font-semibold leading-tight">{item.name}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <label htmlFor="gift-reason-input" className="block text-xs font-semibold text-[#3A2D28]">
              Why did you choose {selectedSpec ? `the ${selectedSpec.name}` : 'this gift'}?{' '}
              <span className="font-normal text-[#8A7970]">(optional — printed on the gift card)</span>
            </label>
            <input
              id="gift-reason-input"
              type="text"
              maxLength={280}
              value={giftReason}
              onChange={(e) => setGiftReason(e.target.value)}
              placeholder={
                selectedSpec
                  ? `e.g., ${selectedSpec.exampleReason}`
                  : 'e.g., A rose because I love my gf so much'
              }
              className="mt-1.5 w-full rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3.5 py-2.5 text-sm text-[#3A2D28] placeholder:text-[#A39388] focus:border-[#C85868] focus:outline-none"
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            {selectedGiftId ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedGiftId(null);
                  setGiftReason('');
                }}
                className="text-xs font-medium text-[#8A7970] underline hover:text-[#3A2D28]"
              >
                Remove gift
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActivePanel('letter')}
                className="rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3.5 py-2 text-xs font-semibold text-[#3A2D28] hover:bg-[#F3E9E0]"
              >
                Add a Letter &rarr;
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('card')}
                className="rounded-xl bg-[#3A2D28] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#524039]"
              >
                Gift Card &rarr;
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. OPTIONAL LETTER INSIDE THE GIFT BOX (TOGETHER WITH THE 3D GIFT!) */}
      {activePanel === 'letter' && (
        <div
          role="dialog"
          aria-label="Write an optional letter to tuck inside the gift box"
          className="fixed bottom-28 left-1/2 z-30 max-h-[74vh] w-[min(560px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#3A2D28]">
                Letter Inside the Box <span className="text-xs font-normal text-[#8A7970]">(optional)</span>
              </h2>
              <p className="text-xs text-[#7D6C63]">
                Folded with a wax seal and tucked right next to your 3D gift inside the box.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close letter writer"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8] hover:text-[#3A2D28]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Stationery paper tones */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {PAPER_STYLES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPaperStyle(p.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  paperStyle === p.id
                    ? 'border-[#C85868] bg-[#FDF1F3] text-[#9E3C4C]'
                    : 'border-[#E6D9CE] bg-[#FAF5F0] text-[#5C4D45]'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-black/15"
                  style={{ backgroundColor: p.bgHex }}
                  aria-hidden="true"
                />
                {p.name}
              </button>
            ))}
          </div>

          <div className="mt-3">
            <label htmlFor="box-letter-body" className="block text-xs font-semibold text-[#3A2D28]">
              Your letter ({letterBody.length}/4000)
            </label>
            <textarea
              id="box-letter-body"
              rows={5}
              maxLength={4000}
              value={letterBody}
              onChange={(e) => setLetterBody(e.target.value)}
              placeholder="Dear Sofia,&#10;&#10;Thank you for filling this year with warmth and laughter. Whenever you look at this little gift, remember how cherished you are..."
              className="font-letter-serif mt-1.5 w-full rounded-xl border border-[#E2D4C8] bg-[#FBF6F0] p-3.5 text-sm leading-relaxed text-[#3A2D28] placeholder:text-[#A8988D] focus:border-[#C85868] focus:outline-none"
            />
          </div>

          <div className="mt-3">
            <label htmlFor="box-letter-sig" className="block text-xs font-semibold text-[#3A2D28]">
              Closing signature <span className="font-normal text-[#8A7970]">(optional)</span>
            </label>
            <input
              id="box-letter-sig"
              type="text"
              maxLength={80}
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder={fromName ? `With love, ${fromName}` : 'e.g., Always yours, Miguel'}
              className="mt-1 w-full rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2 text-sm text-[#3A2D28] focus:border-[#C85868] focus:outline-none"
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            {hasLetter ? (
              <button
                type="button"
                onClick={() => setLetterBody('')}
                className="text-xs font-medium text-[#8A7970] underline hover:text-[#3A2D28]"
              >
                Clear letter
              </button>
            ) : (
              <span className="text-[11px] text-[#8A7970]">Start typing to see the sealed letter appear in the box!</span>
            )}
            <button
              type="button"
              onClick={() => setActivePanel('card')}
              className="rounded-xl bg-[#C85868] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#B24757]"
            >
              {hasLetter ? 'Tuck letter inside & next →' : 'Next: Gift Card →'}
            </button>
          </div>
        </div>
      )}

      {/* 2B. OPTIONAL 3D POLAROID PHOTO INSIDE THE GIFT BOX (CLOUDFLARE R2) */}
      {activePanel === 'photo' && (
        <div
          role="dialog"
          aria-label="Add a Polaroid photo keepsake inside the gift box"
          className="fixed bottom-28 left-1/2 z-30 max-h-[76vh] w-[min(500px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#3A2D28]">
                3D Polaroid Photo <span className="text-xs font-normal text-[#8A7970]">(optional)</span>
              </h2>
              <p className="text-xs text-[#7D6C63]">
                Stands upright inside your open gift box — recipients can tap to zoom in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close photo picker"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8] hover:text-[#3A2D28]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4">
            <PhotoPickerPanel
              photo={photoDraft}
              frameStyle={photoFrameStyle}
              caption={photoCaption}
              onSelectPhoto={handleSelectPhotoDraft}
              onRemovePhoto={handleRemovePhotoDraft}
              onChangeFrame={setPhotoFrameStyle}
              onChangeCaption={setPhotoCaption}
              onZoomPreview={() => setPhotoZoomOpen(true)}
            />
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActivePanel('card')}
              className="rounded-xl bg-[#C85868] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#B24757]"
            >
              {photoDraft ? 'Place Polaroid & next →' : 'Next: Gift Card →'}
            </button>
          </div>
        </div>
      )}

      {/* 3. CHRISTMAS GIFT CARD DESIGN + TO / FROM ONLY (NO HOLIDAY NOTE!) */}
      {activePanel === 'card' && (
        <div
          role="dialog"
          aria-label="Customize Christmas gift card"
          className="fixed bottom-28 left-1/2 z-30 max-h-[76vh] w-[min(640px,94vw)] -translate-x-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#3A2D28]">
                Christmas Gift Card
              </h2>
              <p className="text-xs text-[#7D6C63]">
                Pick a card design and fill in To: and From:. (Write full letters in the Letter tab!)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close gift card editor"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8] hover:text-[#3A2D28]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 6 Card Design Variations */}
          <div className="mt-3.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {GIFT_CARD_DESIGNS.map((design) => {
              const active = cardDesign === design.id;
              return (
                <button
                  key={design.id}
                  type="button"
                  onClick={() => setCardDesign(design.id)}
                  className={`flex flex-col items-center rounded-xl border-2 p-2 text-center transition-all ${
                    active ? 'border-[#C85868] shadow-xs' : 'border-[#EAE0D6] hover:border-[#C85868]/50'
                  }`}
                >
                  <span
                    className="h-7 w-full rounded-md border"
                    style={{ backgroundColor: design.bgHex, borderColor: design.borderHex }}
                    aria-hidden="true"
                  />
                  <span className="mt-1.5 text-[11px] font-semibold text-[#3A2D28]">{design.name}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="flex flex-col justify-center space-y-3">
              <div>
                <label htmlFor="card-to" className="block text-xs font-semibold text-[#3A2D28]">
                  To: *
                </label>
                <input
                  id="card-to"
                  type="text"
                  maxLength={80}
                  value={toName}
                  onChange={(e) => setToName(e.target.value)}
                  placeholder="e.g., My Love, Sofia"
                  className="mt-1 w-full rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2.5 text-sm text-[#3A2D28] focus:border-[#C85868] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="card-from" className="block text-xs font-semibold text-[#3A2D28]">
                  From: *
                </label>
                <input
                  id="card-from"
                  type="text"
                  maxLength={80}
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  placeholder="e.g., Miguel"
                  className="mt-1 w-full rounded-xl border border-[#E2D4C8] bg-[#FAF5F0] px-3 py-2.5 text-sm text-[#3A2D28] focus:border-[#C85868] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setActivePanel('letter')}
                className="inline-flex items-center gap-1.5 self-start text-xs font-medium text-[#4C7C65] hover:underline"
              >
                <Feather className="h-3.5 w-3.5" aria-hidden="true" />
                {hasLetter ? 'Edit optional letter inside the box' : 'Want to tuck a letter inside the box too?'}
              </button>
            </div>

            {/* Live Card Preview (strictly To / From / 3D gift / Why I chose this gift) */}
            <div className="flex flex-col justify-center">
              <ChristmasGiftCardPreview
                designId={cardDesign}
                toName={toName}
                fromName={fromName}
                giftItemId={selectedGiftId ?? undefined}
                giftReason={giftReason}
                compact={true}
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              className="rounded-xl bg-[#C85868] px-4 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#B24757]"
            >
              Done &amp; attach card
            </button>
          </div>
        </div>
      )}

      {/* 4. PASTEL GIFT BOX WRAPPING & RIBBON */}
      {activePanel === 'wrap' && (
        <div
          role="dialog"
          aria-label="Customize gift box wrapping and ribbon"
          className="fixed bottom-28 left-1/2 z-30 w-[min(460px,94vw)] -translate-x-1/2 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#3A2D28]">Wrap &amp; Ribbon</h2>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close wrap options"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3">
            <span className="text-xs font-semibold text-[#6B5B53]">Pastel box paper</span>
            <div className="mt-2 grid grid-cols-3 gap-2">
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
                      ? 'border-[#C85868] bg-[#FDF1F3] text-[#9E3C4C]'
                      : 'border-[#EAE0D6] bg-[#FAF5F0] text-[#3A2D28]'
                  }`}
                >
                  <span
                    className="h-4 w-4 shrink-0 rounded-full border border-black/10"
                    style={{ backgroundColor: preset.boxHex }}
                    aria-hidden="true"
                  />
                  <span className="truncate">{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <span className="text-xs font-semibold text-[#6B5B53]">Satin ribbon</span>
            <div className="mt-2 flex flex-wrap gap-2">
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
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: rib.hex }}
                    aria-hidden="true"
                  />
                  {rib.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. SERVER-ENFORCED UNLOCK SCHEDULE */}
      {activePanel === 'unlock' && (
        <div
          role="dialog"
          aria-label="Configure gift box unlock schedule"
          className="fixed bottom-28 left-1/2 z-30 w-[min(460px,94vw)] -translate-x-1/2 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-5 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#3A2D28]">When can they open it?</h2>
            <button
              type="button"
              onClick={() => setActivePanel(null)}
              aria-label="Close schedule options"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setOpenImmediately(true)}
              className={`rounded-xl border p-3 text-left ${
                openImmediately
                  ? 'border-[#4C7C65] bg-[#EFF6F2] text-[#2F5744]'
                  : 'border-[#EAE0D6] bg-[#FAF5F0] text-[#3A2D28]'
              }`}
            >
              <div className="text-xs font-semibold">Open right away</div>
              <div className="mt-0.5 text-[11px] opacity-80">Recipient can unwrap immediately</div>
            </button>
            <button
              type="button"
              onClick={() => setOpenImmediately(false)}
              className={`rounded-xl border p-3 text-left ${
                !openImmediately
                  ? 'border-[#C85868] bg-[#FDF1F3] text-[#9E3C4C]'
                  : 'border-[#EAE0D6] bg-[#FAF5F0] text-[#3A2D28]'
              }`}
            >
              <div className="flex items-center gap-1 text-xs font-semibold">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Lock until Christmas
              </div>
              <div className="mt-0.5 text-[11px] opacity-80">Server-enforced UTC countdown</div>
            </button>
          </div>

          {!openImmediately && (
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="unlock-date" className="block text-[11px] font-semibold text-[#6B5B53]">
                  Date
                </label>
                <input
                  id="unlock-date"
                  type="date"
                  value={unlockDate}
                  onChange={(e) => setUnlockDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2D4C8] bg-[#FAF5F0] px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label htmlFor="unlock-time" className="block text-[11px] font-semibold text-[#6B5B53]">
                  Local time ({timezone})
                </label>
                <input
                  id="unlock-time"
                  type="time"
                  value={unlockTime}
                  onChange={(e) => setUnlockTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2D4C8] bg-[#FAF5F0] px-2.5 py-2 text-xs"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* 6. SEALED & SHARE RECEIPT */}
      {activePanel === 'sealed' && published && (
        <div
          role="dialog"
          aria-label="Your Christmas gift box is sealed"
          className="fixed left-1/2 top-1/2 z-40 max-h-[86vh] w-[min(560px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-6 shadow-2xl"
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#4C7C65]">
                Sealed &amp; ribbon tied
              </span>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#3A2D28]">
                Your gift box for {toName} is ready!
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setActivePanel(null);
                setIsSealed(false);
              }}
              aria-label="Close share dialog"
              className="rounded-lg p-1.5 text-[#8A7970] hover:bg-[#F7EFE8]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-[#E6D9CE] bg-[#FAF5F0] p-4">
            <div className="text-xs font-semibold text-[#4C7C65]">Share with {toName}</div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                readOnly
                aria-label="Recipient gift box link"
                value={published.recipientUrl}
                className="min-w-0 flex-1 rounded-lg border border-[#E2D4C8] bg-[#FFFDFB] px-3 py-2 font-mono text-xs text-[#3A2D28]"
              />
              <button
                type="button"
                onClick={() => copyText(published.recipientUrl, 'recipient')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4C7C65] px-3.5 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#3E6954]"
              >
                {copiedKey === 'recipient' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedKey === 'recipient' ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              {published.qrDataUrl && (
                <img
                  src={published.qrDataUrl}
                  alt="Printable QR code for recipient gift box"
                  className="h-20 w-20 rounded-lg border border-[#E6D9CE] bg-white p-1"
                />
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(`/gift/${published.publicId}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C85868] px-3.5 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#B24757]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open gift box now
                </button>
                <button
                  type="button"
                  onClick={handleDownloadShareCard}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD1C5] bg-[#FFFDFB] px-3 py-2 text-xs font-medium text-[#3A2D28] hover:bg-[#F7EFE8]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download card
                </button>
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-[#C85868]/25 bg-[#FDF5F6] p-4">
            <div className="text-xs font-semibold text-[#9E3C4C]">Private owner link (save once — do not share)</div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                readOnly
                aria-label="Private owner management link"
                value={published.ownerUrl}
                className="min-w-0 flex-1 rounded-lg border border-[#EAD4D7] bg-[#FFFDFB] px-3 py-2 font-mono text-xs text-[#3A2D28]"
              />
              <button
                type="button"
                onClick={() => copyText(published.ownerUrl, 'owner')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#9E3C4C] px-3.5 py-2 text-xs font-semibold text-[#FFFDFB] hover:bg-[#86303F]"
              >
                {copiedKey === 'owner' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                Copy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BOTTOM PROMPT & PASTEL TACTILE FLOATING DOCK */}
      {/* ===================================================================== */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center px-3 sm:bottom-5">
        {!activePanel && (
          <p className="mb-2.5 max-w-md rounded-full border border-[#E6D9CE]/80 bg-[#FFFDFB] px-3.5 py-1 text-center text-xs font-medium text-[#6B5B53] shadow-xs">
            {statusPrompt}
          </p>
        )}

        <nav
          aria-label="Gift box controls"
          className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-[#E6D9CE] bg-[#FFFDFB] p-1.5 shadow-lg sm:gap-1.5 sm:p-2"
        >
          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'gift' ? null : 'gift')}
            className={`flex min-w-[54px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[70px] sm:px-2.5 ${
              activePanel === 'gift' || selectedGiftId
                ? 'bg-[#FDF1F3] text-[#A33D4E]'
                : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
            }`}
          >
            <Heart className="h-4 w-4" aria-hidden="true" />
            <span>{selectedSpec ? selectedSpec.name.split(' ')[0] : '1 Gift'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'letter' ? null : 'letter')}
            className={`flex min-w-[48px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[64px] sm:px-2.5 ${
              activePanel === 'letter' || hasLetter
                ? 'bg-[#F2F2FA] text-[#4C5199]'
                : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
            }`}
          >
            <Feather className="h-4 w-4" aria-hidden="true" />
            <span>{hasLetter ? 'Letter ✓' : 'Letter'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'photo' ? null : 'photo')}
            className={`flex min-w-[48px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[64px] sm:px-2.5 ${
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
            onClick={() => setActivePanel(activePanel === 'card' ? null : 'card')}
            className={`flex min-w-[48px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[64px] sm:px-2.5 ${
              activePanel === 'card'
                ? 'bg-[#EFF6F2] text-[#3E6B55]'
                : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
            }`}
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span>Card</span>
          </button>

          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'wrap' ? null : 'wrap')}
            className={`flex min-w-[46px] flex-col items-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-colors sm:min-w-[60px] sm:px-2.5 ${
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
            onClick={() => setActivePanel(activePanel === 'unlock' ? null : 'unlock')}
            className={`hidden min-w-[64px] flex-col items-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-medium transition-colors md:flex ${
              activePanel === 'unlock'
                ? 'bg-[#F3ECE6] text-[#3A2D28]'
                : 'text-[#5C4D45] hover:bg-[#F7EFE8]'
            }`}
          >
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            <span>{openImmediately ? 'Now' : 'Dec 25'}</span>
          </button>

          <button
            type="button"
            disabled={publishing}
            onClick={handleSealAndPublish}
            className="flex min-w-[74px] flex-col items-center gap-1 rounded-xl bg-[#C85868] px-3 py-2 text-[11px] font-semibold text-[#FFFDFB] shadow-xs transition-colors hover:bg-[#B24757] disabled:opacity-60 sm:min-w-[88px]"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{publishing ? 'Sealing...' : 'Seal it'}</span>
          </button>
        </nav>
      </div>

      {/* Bottom-Left Subtle Navigation */}
      <div className="fixed bottom-4 left-4 z-20 hidden items-center gap-3 text-xs text-[#7D6C63] md:flex">
        <button type="button" onClick={() => navigate('/inbox')} className="hover:text-[#3A2D28]">
          Secret boxes
        </button>
        <span aria-hidden="true">&middot;</span>
        <button type="button" onClick={() => navigate('/gift/demo-christmas-ready')} className="hover:text-[#3A2D28]">
          Sample box
        </button>
        <span aria-hidden="true">&middot;</span>
        <button type="button" onClick={() => navigate('/manage')} className="hover:text-[#3A2D28]">
          Manage
        </button>
      </div>

      {/* Bottom-Right Iconic Mini Vinyl Turntable & Floating Retro Cassette Music Drawer */}
      <BackgroundMusicWidget
        attachedSong={attachedSong}
        onAttachSong={setAttachedSong}
        externalOpen={musicDrawerOpen}
        onExternalOpenChange={setMusicDrawerOpen}
      />

      {/* Tap-to-Zoom Full-Screen Polaroid Lightbox */}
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
