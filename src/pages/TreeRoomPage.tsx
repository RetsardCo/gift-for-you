import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Gift,
  Lock,
  MapPin,
  Move,
  Plus,
  RotateCw,
  Share2,
  Sparkles,
  Trees,
  X,
} from 'lucide-react';
import {
  BOX_WRAP_PRESETS,
  findOpenRoomSlot,
  GIFT_CARD_DESIGNS,
  GIFT_ITEM_MAP,
  GIFT_ITEMS_3D,
  type GiftCardDesignId,
  type GiftItemId,
  type PhotoFrameStyleId,
  type RoomTheme,
} from '../../shared/giftCatalog';
import type { AttachedSong, RibbonColor, RoomGiftItem, RoomView } from '../../shared/types';
import { detectBrowserTimeZone, formatDateInTimeZone, getDefaultChristmasDate } from '../../shared/time';
import {
  BackgroundMusicWidget,
  BoxSongInlinePicker,
  RecipientCassettePlayer,
} from '../components/BackgroundMusicPlayer';
import { ChristmasGiftCardPreview } from '../components/ChristmasGiftCardPreview';
import { ChristmasTreeRoom3D, type PlacementPreview } from '../components/ChristmasTreeRoom3D';
import { FestiveTopGarland } from '../components/FestiveTopGarland';
import { GiftItemShowcase3D } from '../components/GiftItemShowcase3D';
import {
  FramedPolaroidCard,
  PhotoPickerPanel,
  PolaroidLightboxModal,
  type SelectedPhotoDraft,
} from '../components/PolaroidPhotoUI';
import {
  addGiftToRoom,
  createTreeRoom,
  fetchTreeRoom,
  moveGiftInRoom,
  uploadRoomGiftPhoto,
} from '../utils/api';
import { attachedSongToActiveTrack, sharedMusicPlayer } from '../utils/musicPlayer';
import { useRouter } from '../utils/router';

const RIBBON_OPTIONS: Array<{ id: RibbonColor; name: string; hex: string }> = [
  { id: 'antique-gold', name: 'Gold', hex: '#F5BE38' },
  { id: 'crimson', name: 'Festive Red', hex: '#DC2638' },
  { id: 'forest', name: 'Emerald', hex: '#1A8248' },
  { id: 'ivory', name: 'Cream', hex: '#FFFAF0' },
  { id: 'midnight', name: 'Royal Blue', hex: '#294CA8' },
];

export function TreeRoomPage({ publicId }: { publicId?: string }) {
  const { navigate } = useRouter();
  const activeRoomId = publicId || 'demo-christmas-tree';

  const [room, setRoom] = useState<RoomView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Inspection state
  const [selectedGift, setSelectedGift] = useState<RoomGiftItem | null>(null);
  const [hoveredGift, setHoveredGift] = useState<RoomGiftItem | null>(null);

  // Modals: 'add-gift' | 'create-room' | 'share-room'
  const [modal, setModal] = useState<null | 'add-gift' | 'create-room' | 'share-room'>(null);

  // Add Gift Box draft
  const [draftGiftItemId, setDraftGiftItemId] = useState<GiftItemId>('rose');
  const [draftGiftReason, setDraftGiftReason] = useState('');
  const [draftToName, setDraftToName] = useState('');
  const [draftFromName, setDraftFromName] = useState('');
  const [draftCardDesign, setDraftCardDesign] = useState<GiftCardDesignId>('crimson-holly');
  const [draftMessage, setDraftMessage] = useState('');
  const [draftBoxColor, setDraftBoxColor] = useState<string>('#DC2F40');
  const [draftRibbonColor, setDraftRibbonColor] = useState<RibbonColor>('antique-gold');
  const [draftPhoto, setDraftPhoto] = useState<SelectedPhotoDraft | null>(null);
  const [draftPhotoFrame, setDraftPhotoFrame] = useState<PhotoFrameStyleId>('starry-night');
  const [draftPhotoCaption, setDraftPhotoCaption] = useState('');
  const [draftSong, setDraftSong] = useState<AttachedSong | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState<{
    src: string;
    frameStyle: PhotoFrameStyleId;
    caption: string;
  } | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);

  const draftPhotoUrlRef = useRef<string | null>(null);
  useEffect(() => {
    draftPhotoUrlRef.current = draftPhoto?.previewUrl ?? null;
  }, [draftPhoto]);
  useEffect(() => {
    return () => {
      if (draftPhotoUrlRef.current) URL.revokeObjectURL(draftPhotoUrlRef.current);
      sharedMusicPlayer.pause();
    };
  }, []);

  const handleOpenRoomGift = useCallback((gift: RoomGiftItem) => {
    sharedMusicPlayer.primeForUserGesture();
    setSelectedGift(gift);
    if (gift.isUnlocked && gift.attachedSong) {
      void sharedMusicPlayer.playTrack(attachedSongToActiveTrack(gift.attachedSong), {
        fromUserGesture: true,
      });
    }
  }, []);

  const handleCloseRoomGift = useCallback(() => {
    setSelectedGift((prev) => {
      if (prev?.attachedSong) {
        sharedMusicPlayer.pause();
      }
      return null;
    });
  }, []);

  const handleSelectDraftPhoto = (next: SelectedPhotoDraft) => {
    setDraftPhoto((prev) => {
      if (prev?.previewUrl && prev.previewUrl !== next.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return next;
    });
  };

  const handleRemoveDraftPhoto = () => {
    setDraftPhoto((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setDraftPhotoCaption('');
  };

  // Interactive Floor Placement Mode (either placing a new gift OR moving an existing one!)
  const [placementMode, setPlacementMode] = useState(false);
  const [movingGiftId, setMovingGiftId] = useState<string | null>(null);
  const [placementPos, setPlacementPos] = useState<{ x: number; z: number; rot: number }>({
    x: 2.3,
    z: 1.5,
    rot: 0,
  });
  const [savingPlacement, setSavingPlacement] = useState(false);

  // Create New Room form
  const [newRoomTitle, setNewRoomTitle] = useState('');
  const [newRoomHost, setNewRoomHost] = useState('');
  const [newRoomTheme, setNewRoomTheme] = useState<RoomTheme>('bright-studio');
  const [newRoomOpenNow, setNewRoomOpenNow] = useState(true);
  const [newRoomDate, setNewRoomDate] = useState(() => getDefaultChristmasDate());
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const loadRoom = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTreeRoom(activeRoomId);
      setRoom(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this Christmas Tree Room.');
    } finally {
      setLoading(false);
    }
  }, [activeRoomId]);

  useEffect(() => {
    setSelectedGift(null);
    setPlacementMode(false);
    setMovingGiftId(null);
    loadRoom();
  }, [loadRoom]);

  const startFloorPlacementForNewGift = () => {
    setDraftError(null);
    if (!draftToName.trim() || !draftFromName.trim()) {
      setDraftError('Please enter both To: and From: names on the Christmas gift card.');
      return;
    }
    const slot = findOpenRoomSlot(room?.gifts ?? []);
    setPlacementPos({ x: slot.x, z: slot.z, rot: slot.rotationY });
    setMovingGiftId(null);
    setModal(null);
    setSelectedGift(null);
    setPlacementMode(true);
  };

  const startMovingExistingGift = (gift: RoomGiftItem) => {
    setMovingGiftId(gift.id);
    setDraftToName(gift.recipientName);
    setDraftFromName(gift.senderName);
    setDraftCardDesign(gift.giftCardDesign);
    setDraftBoxColor(gift.boxColor);
    setDraftRibbonColor(gift.ribbonColor);
    setPlacementPos({ x: gift.posX, z: gift.posZ, rot: gift.rotationY });
    setSelectedGift(null);
    setPlacementMode(true);
  };

  const handleConfirmPlacement = async () => {
    if (!room) return;
    setSavingPlacement(true);
    try {
      if (movingGiftId) {
        const updated = await moveGiftInRoom(room.publicId, movingGiftId, {
          posX: placementPos.x,
          posZ: placementPos.z,
          rotationY: placementPos.rot,
        });
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                gifts: prev.gifts.map((g) =>
                  g.id === movingGiftId
                    ? { ...g, posX: updated.posX, posZ: updated.posZ, rotationY: updated.rotationY }
                    : g
                ),
              }
            : prev
        );
      } else {
        const created = await addGiftToRoom(room.publicId, {
          recipientName: draftToName.trim(),
          senderName: draftFromName.trim(),
          giftItemId: draftGiftItemId,
          giftReason: draftGiftReason.trim(),
          giftCardDesign: draftCardDesign,
          message: draftMessage.trim(),
          boxColor: draftBoxColor,
          ribbonColor: draftRibbonColor,
          posX: placementPos.x,
          posZ: placementPos.z,
          rotationY: placementPos.rot,
          photoFrameStyle: draftPhotoFrame,
          photoCaption: draftPhotoCaption.trim(),
          attachedSong: draftSong ?? undefined,
        });

        let placedGift: RoomGiftItem = created;
        if (draftPhoto && created.photoUploadToken) {
          const uploaded = await uploadRoomGiftPhoto(
            room.publicId,
            created.id,
            created.photoUploadToken,
            draftPhoto.blob,
            draftPhoto.mimeType
          );
          if (placedGift.isUnlocked) {
            placedGift = {
              ...placedGift,
              photoUrl: uploaded.photoUrl,
              photoFrameStyle: draftPhotoFrame,
              photoCaption: draftPhotoCaption.trim(),
            };
          }
        }

        setRoom((prev) => (prev ? { ...prev, gifts: [...prev.gifts, placedGift] } : prev));
        // Reset gift form for next box
        setDraftToName('');
        setDraftGiftReason('');
        setDraftMessage('');
        setDraftSong(null);
        handleRemoveDraftPhoto();
      }
      setPlacementMode(false);
      setMovingGiftId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save gift box placement.');
    } finally {
      setSavingPlacement(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomTitle.trim() || !newRoomHost.trim()) return;
    setCreatingRoom(true);
    try {
      const created = await createTreeRoom({
        title: newRoomTitle.trim(),
        hostName: newRoomHost.trim(),
        theme: newRoomTheme,
        openImmediately: newRoomOpenNow,
        unlockLocalDate: newRoomOpenNow ? undefined : newRoomDate,
        unlockLocalTime: newRoomOpenNow ? undefined : '09:00',
        timezone: detectBrowserTimeZone(),
      });
      setModal('share-room');
      setNewRoomTitle('');
      setNewRoomHost('');
      navigate(created.roomPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/room/${activeRoomId}` : '';

  const copyRoomLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const isDarkRoom = room?.theme === 'twilight-pine';
  const placementPreview: PlacementPreview | null = placementMode
    ? {
        boxColor: draftBoxColor,
        ribbonColor: draftRibbonColor,
        toName: draftToName || 'Recipient',
        fromName: draftFromName || 'You',
        cardDesign: draftCardDesign,
        posX: placementPos.x,
        posZ: placementPos.z,
        rotationY: placementPos.rot,
      }
    : null;

  return (
    <div
      className={`relative h-screen w-screen overflow-hidden ${
        isDarkRoom ? 'bg-[#1D252C] text-[#FAF5F0]' : 'bg-[#F3ECE6] text-[#3A2D28]'
      }`}
    >
      {/* Full-Viewport 3D Christmas Tree Room */}
      <div className="fixed inset-0 z-0">
        {room && (
          <ChristmasTreeRoom3D
            theme={room.theme}
            gifts={room.gifts}
            selectedGiftId={selectedGift?.id ?? null}
            onSelectGift={handleOpenRoomGift}
            onHoverGift={setHoveredGift}
            placementMode={placementMode}
            placementPreview={placementPreview}
            onPlacementMove={(x, z) => setPlacementPos((p) => ({ ...p, x, z }))}
          />
        )}
      </div>

      {/* Pinoy Pasko Christmas Lights & Parols Header */}
      <FestiveTopGarland dark={isDarkRoom} />

      {/* Top HUD Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-[62px] z-20 flex items-start justify-between gap-3 px-4 sm:top-[70px] sm:px-7">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            aria-label="Back to single gift box studio"
            className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-xs transition-colors ${
              isDarkRoom
                ? 'border-white/15 bg-[#1B2B24] text-[#FAF7F2] hover:bg-[#24382F]'
                : 'border-[#E5DDD0] bg-white text-[#1C1917] hover:bg-[#FAF8F4]'
            }`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <div>
            <h1 className="font-display text-base font-semibold leading-tight sm:text-lg">
              {room ? room.title : loading ? 'Opening tree room...' : 'Christmas Tree Room'}
            </h1>
            <p className={`text-[11px] sm:text-xs ${isDarkRoom ? 'text-[#C2CBC5]' : 'text-[#6B6259]'}`}>
              {room
                ? `Hosted by ${room.hostName} · ${room.gifts.length} gift ${room.gifts.length === 1 ? 'box' : 'boxes'} under the tree`
                : 'Collaborative 3D Christmas Tree Room'}
            </p>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setModal('share-room')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-xs transition-colors ${
              isDarkRoom
                ? 'border-white/15 bg-[#1B2B24] text-[#FAF7F2] hover:bg-[#24382F]'
                : 'border-[#E5DDD0] bg-white text-[#1C1917] hover:bg-[#FAF8F4]'
            }`}
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Share room</span>
          </button>
          <button
            type="button"
            onClick={() => setModal('create-room')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#4C7C65] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#3F6A56]"
          >
            <Trees className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Create my room</span>
            <span className="sm:hidden">New</span>
          </button>
        </div>
      </header>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="fixed left-1/2 top-24 z-30 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#C8232C]/25 bg-white px-4 py-2.5 text-xs font-medium text-[#9B1C24] shadow-md"
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* INTERACTIVE FLOOR PLACEMENT HUD (WHEN USER IS CHOOSING A SPOT!) */}
      {/* ===================================================================== */}
      {placementMode && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex flex-col items-center px-3">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-[#1E5B40]/30 bg-white px-4 py-3 text-[#1C1917] shadow-xl">
            <div className="flex items-center gap-2 pr-2 text-xs font-medium text-[#1E5B40]">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>
                Tap anywhere on the floor around the tree to move your gift box ({placementPos.x.toFixed(1)},{' '}
                {placementPos.z.toFixed(1)})
              </span>
            </div>

            <button
              type="button"
              onClick={() => setPlacementPos((p) => ({ ...p, rot: p.rot + Math.PI / 4 }))}
              className="inline-flex items-center gap-1 rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F0EBE2]"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              Rotate
            </button>

            <button
              type="button"
              onClick={() => {
                setPlacementMode(false);
                setMovingGiftId(null);
              }}
              className="rounded-xl border border-[#DDD4C6] bg-white px-3 py-2 text-xs font-medium text-[#57534E] hover:bg-[#FAF8F4]"
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={savingPlacement}
              onClick={handleConfirmPlacement}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8232C] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#A81C24] disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {savingPlacement ? 'Placing...' : movingGiftId ? 'Save new spot' : 'Place gift box here'}
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* DEFAULT ROOM BOTTOM DOCK (WHEN NOT IN PLACEMENT MODE) */}
      {/* ===================================================================== */}
      {!placementMode && room && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex flex-col items-center px-3">
          <p className="mb-2.5 rounded-full bg-white/95 px-3.5 py-1 text-center text-xs font-medium text-[#57534E] shadow-xs">
            {hoveredGift
              ? `Gift for ${hoveredGift.recipientName} from ${hoveredGift.senderName} — tap to open`
              : 'Tap any gift box under the tree to inspect its card, or add your own gift box anywhere!'}
          </p>

          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-[#E5DDD0] bg-white p-2 shadow-lg">
            <button
              type="button"
              onClick={() => setModal('add-gift')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#C85868] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#B24757]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add a gift box
            </button>

            {/* Quick scrollable pills of placed boxes so mobile/keyboard users can also open any box */}
            {room.gifts.length > 0 && (
              <div className="hidden max-w-[380px] items-center gap-1.5 overflow-x-auto px-1 sm:flex">
                {room.gifts.slice(0, 6).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleOpenRoomGift(g)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-medium transition-colors ${
                      selectedGift?.id === g.id
                        ? 'border-[#C8232C] bg-[#FDF2F2] text-[#8B1E24]'
                        : 'border-[#E6DFD3] bg-[#FAF8F4] text-[#292524] hover:border-[#C8232C]/40'
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: g.boxColor }}
                      aria-hidden="true"
                    />
                    <span>To: {g.recipientName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* INSPECT SELECTED GIFT BOX MODAL */}
      {/* ===================================================================== */}
      {selectedGift && room && (
        <div
          role="dialog"
          aria-label={`Gift box for ${selectedGift.recipientName}`}
          className="fixed left-1/2 top-1/2 z-40 max-h-[86vh] w-[min(600px,94vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#E5DDD0] bg-white p-6 text-[#1C1917] shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5B40]">
                Gift Box under the Tree
              </span>
              <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#1C1917]">
                To: {selectedGift.recipientName}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleCloseRoomGift}
              aria-label="Close gift inspection"
              className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#F5F2EC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {/* 3D Gift Showcase (or Server-Locked Notice) */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#E8E1D5] bg-[#FAF7F2] p-3">
              {selectedGift.isUnlocked && selectedGift.giftItemId ? (
                <>
                  <GiftItemShowcase3D itemId={selectedGift.giftItemId} className="h-48 w-full" />
                  <div className="mt-2 text-center">
                    <div className="text-sm font-semibold text-[#1C1917]">
                      {GIFT_ITEM_MAP[selectedGift.giftItemId]?.name}
                    </div>
                    <div className="text-[11px] text-[#6B6259]">Drag to inspect 3D gift</div>
                  </div>
                </>
              ) : (
                <div className="flex h-48 flex-col items-center justify-center text-center">
                  <Lock className="h-8 w-8 text-[#C8232C]" aria-hidden="true" />
                  <div className="mt-3 text-sm font-semibold text-[#1C1917]">Sealed until Christmas</div>
                  <p className="mt-1 text-xs text-[#6B6259]">
                    Opens {formatDateInTimeZone(room.unlockAt, room.timezone)} ({room.timezone})
                  </p>
                </div>
              )}
            </div>

            {/* Christmas Gift Card Preview (To / From / 3D gift / Why I chose this gift — no note) */}
            <ChristmasGiftCardPreview
              designId={selectedGift.giftCardDesign}
              toName={selectedGift.recipientName}
              fromName={selectedGift.senderName}
              giftItemId={selectedGift.isUnlocked ? selectedGift.giftItemId : undefined}
              giftReason={selectedGift.isUnlocked ? selectedGift.giftReason : undefined}
              compact={true}
            />
          </div>

          {/* Attached Gift Box Song Cassette (auto-plays on unwrap tap while reading letter) */}
          {selectedGift.isUnlocked && selectedGift.attachedSong && (
            <div className="mt-4">
              <RecipientCassettePlayer
                song={selectedGift.attachedSong}
                senderName={selectedGift.senderName}
                autoPlay={true}
                compact
              />
            </div>
          )}

          {/* Optional 3D Polaroid Keepsake Photo tucked inside the box */}
          {selectedGift.isUnlocked && selectedGift.photoUrl && (
            <div className="mt-4 flex flex-col items-center rounded-xl border border-[#E6D9CE] bg-[#FAF6F1] p-4">
              <div className="w-full max-w-[230px]">
                <FramedPolaroidCard
                  src={selectedGift.photoUrl}
                  frameStyle={selectedGift.photoFrameStyle || 'classic'}
                  caption={selectedGift.photoCaption || ''}
                  alt={selectedGift.photoCaption || `Keepsake photo from ${selectedGift.senderName}`}
                  onZoom={() =>
                    setZoomPhoto({
                      src: selectedGift.photoUrl!,
                      frameStyle: selectedGift.photoFrameStyle || 'classic',
                      caption: selectedGift.photoCaption || '',
                    })
                  }
                />
              </div>
              <p className="mt-2 text-[11px] text-[#7D6C63]">Tap Polaroid to zoom in</p>
            </div>
          )}

          {/* Optional Letter tucked inside the box */}
          {selectedGift.isUnlocked && selectedGift.message && selectedGift.message.trim().length > 0 && (
            <div className="mt-4 rounded-xl border border-[#E6D9CE] bg-[#FBF5EC] p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A7162]">
                Letter tucked inside the box
              </div>
              <p className="font-letter-serif mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#3A2D28]">
                {selectedGift.message}
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEE8DC] pt-4">
            <button
              type="button"
              onClick={() => startMovingExistingGift(selectedGift)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3.5 py-2 text-xs font-semibold text-[#1C1917] hover:bg-[#F0EBE2]"
            >
              <Move className="h-3.5 w-3.5" aria-hidden="true" />
              Move gift box on floor
            </button>
            <button
              type="button"
              onClick={handleCloseRoomGift}
              className="rounded-xl bg-[#1C1917] px-4 py-2 text-xs font-semibold text-white hover:bg-[#332E2A]"
            >
              Back to tree
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ADD A GIFT BOX TO ROOM MODAL */}
      {/* ===================================================================== */}
      {modal === 'add-gift' && (
        <div
          role="dialog"
          aria-label="Add a gift box to the Christmas Tree Room"
          className="fixed left-1/2 top-1/2 z-40 max-h-[88vh] w-[min(680px,95vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[#E5DDD0] bg-white p-6 text-[#1C1917] shadow-2xl"
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#C8232C]">
                Step 1 of 2 · Pack your gift box
              </span>
              <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#1C1917]">
                Add a gift box under the tree
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setModal(null)}
              aria-label="Close add gift dialog"
              className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#F5F2EC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {draftError && (
            <div className="mt-3 rounded-xl border border-[#C8232C]/25 bg-[#FDF2F2] px-3.5 py-2 text-xs font-medium text-[#9B1C24]">
              {draftError}
            </div>
          )}

          {/* Pick 1 3D Gift */}
          <div className="mt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1C1917]">1. Pick 1 3D gift to put inside</span>
              <span className="text-[11px] text-[#6B6259]">Selected: {GIFT_ITEM_MAP[draftGiftItemId].name}</span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {GIFT_ITEMS_3D.map((item) => {
                const active = draftGiftItemId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDraftGiftItemId(item.id)}
                    className={`rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#C8232C] bg-[#FDF2F2] text-[#8B1E24]'
                        : 'border-[#E6DFD3] bg-[#FAF8F4] text-[#292524] hover:border-[#C8232C]/40'
                    }`}
                  >
                    {item.name}
                  </button>
                );
              })}
            </div>

            <div className="mt-3">
              <label htmlFor="room-gift-reason" className="block text-xs font-semibold text-[#1C1917]">
                Why did you choose the {GIFT_ITEM_MAP[draftGiftItemId].name}?{' '}
                <span className="font-normal text-[#78716C]">(optional)</span>
              </label>
              <input
                id="room-gift-reason"
                type="text"
                maxLength={280}
                value={draftGiftReason}
                onChange={(e) => setDraftGiftReason(e.target.value)}
                placeholder={`e.g., ${GIFT_ITEM_MAP[draftGiftItemId].exampleReason}`}
                className="mt-1 w-full rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#C8232C] focus:outline-none"
              />
            </div>
          </div>

          {/* Gift Card Design + To & From */}
          <div className="mt-4 border-t border-[#EEE8DC] pt-4">
            <span className="text-xs font-semibold text-[#1C1917]">2. Christmas Gift Card (To: &amp; From:)</span>
            <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              {GIFT_CARD_DESIGNS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDraftCardDesign(d.id)}
                  className={`flex flex-col items-center rounded-lg border-2 p-1.5 text-center ${
                    draftCardDesign === d.id ? 'border-[#C8232C]' : 'border-[#E6DFD3]'
                  }`}
                >
                  <span
                    className="h-5 w-full rounded border"
                    style={{ backgroundColor: d.bgHex, borderColor: d.borderHex }}
                    aria-hidden="true"
                  />
                  <span className="mt-1 text-[10px] font-semibold">{d.name}</span>
                </button>
              ))}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="room-gift-to" className="block text-xs font-semibold text-[#1C1917]">
                  To: *
                </label>
                <input
                  id="room-gift-to"
                  type="text"
                  maxLength={60}
                  value={draftToName}
                  onChange={(e) => setDraftToName(e.target.value)}
                  placeholder="Recipient name"
                  className="mt-1 w-full rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#C8232C] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="room-gift-from" className="block text-xs font-semibold text-[#1C1917]">
                  From: *
                </label>
                <input
                  id="room-gift-from"
                  type="text"
                  maxLength={60}
                  value={draftFromName}
                  onChange={(e) => setDraftFromName(e.target.value)}
                  placeholder="Your name"
                  className="mt-1 w-full rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3 py-2 text-sm focus:border-[#C8232C] focus:outline-none"
                />
              </div>
            </div>

          </div>

          {/* Optional Letter tucked inside the gift box (separate from the Gift Card!) */}
          <div className="mt-4 border-t border-[#EEE8DC] pt-4">
            <label htmlFor="room-gift-msg" className="block text-xs font-semibold text-[#3A2D28]">
              3. Letter inside the box <span className="font-normal text-[#8A7970]">(optional — tucked inside with the 3D gift)</span>
            </label>
            <textarea
              id="room-gift-msg"
              rows={3}
              maxLength={1500}
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              placeholder="Write a personal holiday letter to tuck inside this gift box..."
              className="font-letter-serif mt-1.5 w-full rounded-xl border border-[#E2D4C8] bg-[#FBF6F0] px-3.5 py-2.5 text-sm leading-relaxed text-[#3A2D28] focus:border-[#C85868] focus:outline-none"
            />
          </div>

          {/* Optional Polaroid Photo Keepsake inside the box */}
          <div className="mt-4 border-t border-[#EEE8DC] pt-4">
            <span className="mb-2 block text-xs font-semibold text-[#3A2D28]">
              4. Polaroid photo inside the box <span className="font-normal text-[#8A7970]">(optional)</span>
            </span>
            <PhotoPickerPanel
              photo={draftPhoto}
              frameStyle={draftPhotoFrame}
              caption={draftPhotoCaption}
              onSelectPhoto={handleSelectDraftPhoto}
              onRemovePhoto={handleRemoveDraftPhoto}
              onChangeFrame={setDraftPhotoFrame}
              onChangeCaption={setDraftPhotoCaption}
              onZoomPreview={() => {
                if (draftPhoto) {
                  setZoomPhoto({
                    src: draftPhoto.previewUrl,
                    frameStyle: draftPhotoFrame,
                    caption: draftPhotoCaption,
                  });
                }
              }}
              compact
            />
          </div>

          {/* Optional Gift Box Song Cassette */}
          <div className="mt-4 border-t border-[#EEE8DC] pt-4">
            <span className="mb-2 block text-xs font-semibold text-[#3A2D28]">
              5. Song inside the box <span className="font-normal text-[#8A7970]">(optional)</span>
            </span>
            <BoxSongInlinePicker attachedSong={draftSong} onChange={setDraftSong} />
          </div>

          {/* Box Wrap & Ribbon */}
          <div className="mt-4 border-t border-[#EEE8DC] pt-4">
            <span className="text-xs font-semibold text-[#3A2D28]">6. Box wrap &amp; ribbon</span>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {BOX_WRAP_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDraftBoxColor(p.boxHex);
                    setDraftRibbonColor(p.ribbon);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                    draftBoxColor === p.boxHex
                      ? 'border-[#C8232C] bg-[#FDF2F2] text-[#8B1E24]'
                      : 'border-[#E6DFD3] bg-[#FAF8F4]'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: p.boxHex }}
                    aria-hidden="true"
                  />
                  {p.name}
                </button>
              ))}
              <span className="mx-1 text-[#D6CEC2]" aria-hidden="true">|</span>
              {RIBBON_OPTIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setDraftRibbonColor(r.id)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    draftRibbonColor === r.id
                      ? 'border-[#1C1917] bg-[#1C1917] text-white'
                      : 'border-[#E6DFD3] bg-white'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/20"
                    style={{ backgroundColor: r.hex }}
                    aria-hidden="true"
                  />
                  {r.name}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModal(null)}
              className="rounded-xl border border-[#DDD4C6] px-4 py-2.5 text-xs font-medium text-[#57534E]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={startFloorPlacementForNewGift}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E5B40] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#174832]"
            >
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              Next: Choose spot in room &rarr;
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* CREATE YOUR OWN 3D CHRISTMAS TREE ROOM MODAL */}
      {/* ===================================================================== */}
      {modal === 'create-room' && (
        <div
          role="dialog"
          aria-label="Create a new 3D Christmas Tree Room"
          className="fixed left-1/2 top-1/2 z-40 w-[min(480px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#E5DDD0] bg-white p-6 text-[#1C1917] shadow-2xl"
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5B40]">
                Cloudflare D1 Powered Room
              </span>
              <h2 className="mt-0.5 font-display text-2xl font-semibold text-[#1C1917]">
                Create a Christmas Tree Room
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setModal(null)}
              aria-label="Close create room dialog"
              className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#F5F2EC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleCreateRoom} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="new-room-title" className="block text-xs font-semibold text-[#1C1917]">
                Room name *
              </label>
              <input
                id="new-room-title"
                type="text"
                required
                maxLength={90}
                value={newRoomTitle}
                onChange={(e) => setNewRoomTitle(e.target.value)}
                placeholder="e.g., The Reyes Family Tree"
                className="mt-1 w-full rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3.5 py-2.5 text-sm focus:border-[#1E5B40] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="new-room-host" className="block text-xs font-semibold text-[#1C1917]">
                Your name *
              </label>
              <input
                id="new-room-host"
                type="text"
                required
                maxLength={80}
                value={newRoomHost}
                onChange={(e) => setNewRoomHost(e.target.value)}
                placeholder="e.g., Richard"
                className="mt-1 w-full rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3.5 py-2.5 text-sm focus:border-[#1E5B40] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#1C1917]">Room atmosphere</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {[
                  { id: 'bright-studio' as const, name: 'Bright Studio' },
                  { id: 'cozy-cabin' as const, name: 'Cozy Cabin' },
                  { id: 'twilight-pine' as const, name: 'Twilight Pine' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setNewRoomTheme(t.id)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold ${
                      newRoomTheme === t.id
                        ? 'border-[#1E5B40] bg-[#F2F8F5] text-[#143E2B]'
                        : 'border-[#E6DFD3] bg-[#FAF8F4]'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#1C1917]">Gift unwrapping</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewRoomOpenNow(true)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold ${
                    newRoomOpenNow ? 'border-[#1E5B40] bg-[#F2F8F5] text-[#143E2B]' : 'border-[#E6DFD3]'
                  }`}
                >
                  Open gifts anytime
                </button>
                <button
                  type="button"
                  onClick={() => setNewRoomOpenNow(false)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold ${
                    !newRoomOpenNow ? 'border-[#C8232C] bg-[#FDF2F2] text-[#8B1E24]' : 'border-[#E6DFD3]'
                  }`}
                >
                  Lock until Dec 25
                </button>
              </div>
              {!newRoomOpenNow && (
                <input
                  type="date"
                  value={newRoomDate}
                  onChange={(e) => setNewRoomDate(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3 py-2 text-xs"
                />
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-xl border border-[#DDD4C6] px-4 py-2 text-xs font-medium text-[#57534E]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingRoom}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8232C] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A81C24] disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {creatingRoom ? 'Creating room...' : 'Create & enter room'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SHARE ROOM LINK MODAL */}
      {/* ===================================================================== */}
      {modal === 'share-room' && room && (
        <div
          role="dialog"
          aria-label="Share Christmas Tree Room link"
          className="fixed left-1/2 top-1/2 z-40 w-[min(460px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[#E5DDD0] bg-white p-6 text-[#1C1917] shadow-2xl"
        >
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1E5B40]">
                Invite friends &amp; family
              </span>
              <h2 className="mt-0.5 font-display text-xl font-semibold text-[#1C1917]">
                Share &ldquo;{room.title}&rdquo;
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setModal(null)}
              aria-label="Close share dialog"
              className="rounded-lg p-1.5 text-[#78716C] hover:bg-[#F5F2EC]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-xs text-[#6B6259]">
            Anyone with this link arrives directly in your 3D Christmas Tree Room and can add their own
            gift box anywhere around the tree.
          </p>
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              readOnly
              aria-label="Shareable room link"
              value={shareUrl}
              className="min-w-0 flex-1 rounded-xl border border-[#DDD4C6] bg-[#FAF8F4] px-3 py-2 font-mono text-xs text-[#1C1917]"
            />
            <button
              type="button"
              onClick={copyRoomLink}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E5B40] px-4 py-2 text-xs font-semibold text-white hover:bg-[#174832]"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedLink ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="mt-4 flex items-center gap-2 text-[11px] text-[#78716C]">
            <Gift className="h-3.5 w-3.5 text-[#C8232C]" aria-hidden="true" />
            <span>Up to {room.maxGifts} 3D gift boxes can be placed around this tree.</span>
          </div>
        </div>
      )}

      {/* Floating Room Background Music Vinyl Launcher */}
      {!placementMode && !modal && !selectedGift && <BackgroundMusicWidget />}

      {/* Full-Screen Polaroid Zoom Lightbox */}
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
