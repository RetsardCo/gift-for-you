import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FastForward,
  Flag,
  Gift,
  Lock,
  MailOpen,
  Music,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SafeGiftMetadata, UnlockedGiftContent } from '../../shared/types';
import { decomposeCountdown, formatDateInTimeZone } from '../../shared/time';
import {
  ApiError,
  fetchRecipientContent,
  fetchRecipientMetadata,
  recordGiftOpen,
} from '../utils/api';
import { HolidayAmbienceEngine } from '../utils/audio';
import { attachedSongToActiveTrack, sharedMusicPlayer } from '../utils/musicPlayer';
import { GIFT_ITEM_MAP, type PhotoFrameStyleId } from '../../shared/giftCatalog';
import { RecipientCassettePlayer } from '../components/BackgroundMusicPlayer';
import { ChristmasGiftCardPreview } from '../components/ChristmasGiftCardPreview';
import { GiftItemShowcase3D } from '../components/GiftItemShowcase3D';
import { GiftViewport } from '../components/GiftViewport';
import { LetterPaper } from '../components/LetterPaper';
import { FramedPolaroidCard, PolaroidLightboxModal } from '../components/PolaroidPhotoUI';
import { SiteLayout } from '../components/SiteLayout';
import { Link } from '../utils/router';

type RecipientViewState =
  | 'loading'
  | 'invalid'
  | 'revoked'
  | 'expired'
  | 'error'
  | 'locked'
  | 'ready_to_open'
  | 'opening'
  | 'opened';

const GIFT_ROOM_BACKDROP = '/src/assets/images/gift_room_backdrop_1797736743479.jpg';

export function RecipientPage({ publicId }: { publicId: string }) {
  const [viewState, setViewState] = useState<RecipientViewState>('loading');
  const [metadata, setMetadata] = useState<SafeGiftMetadata | null>(null);
  const [content, setContent] = useState<UnlockedGiftContent | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  // Offset between server UTC clock and local performance clock (device clock is never trusted for unlock)
  const serverOffsetMsRef = useRef<number>(0);
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [openProgress, setOpenProgress] = useState(0);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    url: string;
    caption: string;
    frameStyle: PhotoFrameStyleId;
  } | null>(null);

  // User-initiated ambient soundscape (strictly OFF until user clicks play)
  const ambienceRef = useRef<HolidayAmbienceEngine | null>(null);
  const [ambienceOn, setAmbienceOn] = useState(false);
  const [ambienceVol, setAmbienceVol] = useState(0.35);

  const openingTimerRef = useRef<number | null>(null);

  const loadMetadata = useCallback(async () => {
    try {
      const meta = await fetchRecipientMetadata(publicId);
      const serverMs = Date.parse(meta.serverTime);
      if (!Number.isNaN(serverMs)) {
        serverOffsetMsRef.current = serverMs - Date.now();
      }
      setMetadata(meta);
      setTickNow(Date.now());
      if (meta.state === 'unlocked') {
        setViewState((prev) => (prev === 'opening' || prev === 'opened' ? prev : 'ready_to_open'));
      } else {
        setViewState('locked');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'GIFT_REVOKED' || err.extra?.state === 'revoked') {
          setViewState('revoked');
          return;
        }
        if (err.code === 'GIFT_EXPIRED' || err.extra?.state === 'expired') {
          setViewState('expired');
          return;
        }
        if (err.status === 404) {
          setViewState('invalid');
          return;
        }
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Could not reach the Gift For You server.');
      }
      setViewState('error');
    }
  }, [publicId]);

  useEffect(() => {
    setViewState('loading');
    setMetadata(null);
    setContent(null);
    setOpenProgress(0);
    loadMetadata();
  }, [loadMetadata]);

  // Countdown tick (1Hz display) + periodic 60s server resynchronization when locked
  useEffect(() => {
    if (viewState !== 'locked' || !metadata) return;
    const interval = window.setInterval(() => {
      setTickNow(Date.now());
    }, 1000);
    const resync = window.setInterval(() => {
      loadMetadata();
    }, 60_000);
    return () => {
      clearInterval(interval);
      clearInterval(resync);
    };
  }, [viewState, metadata, loadMetadata]);

  const countdown = useMemo(() => {
    if (!metadata) return null;
    return decomposeCountdown(metadata.unlockAt, tickNow + serverOffsetMsRef.current);
  }, [metadata, tickNow]);

  // When server-synced countdown hits zero, re-verify with the server rather than unlocking locally!
  const didResyncAtZeroRef = useRef(false);
  useEffect(() => {
    if (viewState === 'locked' && countdown?.isUnlocked && !didResyncAtZeroRef.current) {
      didResyncAtZeroRef.current = true;
      loadMetadata();
    }
  }, [viewState, countdown, loadMetadata]);

  useEffect(() => {
    return () => {
      if (openingTimerRef.current) clearInterval(openingTimerRef.current);
      ambienceRef.current?.stop();
      sharedMusicPlayer.pause();
    };
  }, []);

  const completeOpenReveal = useCallback(async () => {
    sharedMusicPlayer.primeForUserGesture();
    if (openingTimerRef.current) {
      clearInterval(openingTimerRef.current);
      openingTimerRef.current = null;
    }
    setOpenProgress(1);
    try {
      const unlocked = await fetchRecipientContent(publicId);
      setContent(unlocked);
      setViewState('opened');
      if (unlocked.decoration.attachedSong) {
        void sharedMusicPlayer.playTrack(
          attachedSongToActiveTrack(unlocked.decoration.attachedSong),
          { fromUserGesture: true }
        );
      }
      recordGiftOpen(publicId).catch(() => {});
    } catch (err) {
      if (err instanceof ApiError && err.status === 423) {
        // Server still says locked (e.g. device clock was manipulated)
        setOpenProgress(0);
        setViewState('locked');
        loadMetadata();
        return;
      }
      setErrorMessage(err instanceof Error ? err.message : 'Unable to open this delivery right now.');
      setViewState('error');
    }
  }, [publicId, loadMetadata]);

  const handleStartOpen = () => {
    if (viewState !== 'ready_to_open') return;
    // Unlock browser audio synchronously during the recipient's unwrap gesture
    sharedMusicPlayer.primeForUserGesture();

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      completeOpenReveal();
      return;
    }

    setViewState('opening');
    setOpenProgress(0.05);

    // Fetch content in parallel with smooth 3.4s opening sequence (never stalls user)
    let fetchedContent: UnlockedGiftContent | null = null;
    let fetchError: unknown = null;
    const fetchPromise = fetchRecipientContent(publicId)
      .then((res) => {
        fetchedContent = res;
      })
      .catch((e) => {
        fetchError = e;
      });

    const durationMs = 3400;
    const startedAt = Date.now();
    openingTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(1, elapsed / durationMs);
      setOpenProgress(pct);
      if (pct >= 1) {
        if (openingTimerRef.current) {
          clearInterval(openingTimerRef.current);
          openingTimerRef.current = null;
        }
        fetchPromise.finally(() => {
          if (fetchedContent) {
            setContent(fetchedContent);
            setViewState('opened');
            if (fetchedContent.decoration.attachedSong) {
              void sharedMusicPlayer.playTrack(
                attachedSongToActiveTrack(fetchedContent.decoration.attachedSong),
                { fromUserGesture: true }
              );
            }
            recordGiftOpen(publicId).catch(() => {});
          } else if (fetchError instanceof ApiError && fetchError.status === 423) {
            setOpenProgress(0);
            setViewState('locked');
            loadMetadata();
          } else {
            setErrorMessage(
              fetchError instanceof Error ? fetchError.message : 'Could not load delivery content.'
            );
            setViewState('error');
          }
        });
      }
    }, 60);
  };

  const toggleAmbience = () => {
    const mode = content?.decoration.ambienceId;
    if (!mode || mode === 'none') return;
    if (!ambienceRef.current) ambienceRef.current = new HolidayAmbienceEngine();
    if (ambienceOn) {
      ambienceRef.current.stop();
      setAmbienceOn(false);
    } else {
      ambienceRef.current.setVolume(ambienceVol);
      ambienceRef.current.start(mode);
      setAmbienceOn(true);
    }
  };

  const photos = useMemo(
    () => (content?.media ?? []).filter((m) => m.type === 'image'),
    [content]
  );
  const audioAttachment = useMemo(
    () => (content?.media ?? []).find((m) => m.type === 'audio') ?? null,
    [content]
  );

  const isDarkRoom = viewState !== 'opened';

  return (
    <SiteLayout variant={isDarkRoom ? 'dark-room' : 'default'}>
      {/* LOADING STATE */}
      {viewState === 'loading' && (
        <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#FAF7F2]/20 border-t-[#D9B675]" />
          <p className="mt-4 text-sm text-[#D6CEC2]">Checking the post office seal...</p>
        </div>
      )}

      {/* INVALID / REVOKED / EXPIRED / ERROR STATES */}
      {(viewState === 'invalid' ||
        viewState === 'revoked' ||
        viewState === 'expired' ||
        viewState === 'error') && (
        <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-6 text-center">
          <h1 className="font-display text-3xl font-semibold text-[#FAF7F2]">
            {viewState === 'revoked'
              ? 'This delivery was withdrawn'
              : viewState === 'expired'
                ? 'This delivery has expired'
                : viewState === 'invalid'
                  ? 'No delivery found at this address'
                  : 'We could not open the post room'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#C8C0B4]">
            {viewState === 'revoked'
              ? 'The sender revoked access to this Christmas delivery, so its contents are no longer available.'
              : viewState === 'expired'
                ? 'Published deliveries are automatically cleared 90 days after their opening date to protect privacy.'
                : viewState === 'invalid'
                  ? 'Double-check the link from your sender, or ask them to share it again.'
                  : errorMessage || 'Please try refreshing the page in a moment.'}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {viewState === 'error' && (
              <button
                type="button"
                onClick={loadMetadata}
                className="rounded-lg bg-[#8B1E24] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-[#70161B]"
              >
                Try again
              </button>
            )}
            <Link
              to="/"
              className="rounded-lg border border-white/20 px-5 py-2.5 text-sm font-medium text-[#FAF7F2] hover:bg-white/10"
            >
              Return to Post Office
            </Link>
          </div>
        </div>
      )}

      {/* LOCKED, READY_TO_OPEN, AND OPENING STATES (QUIET CANDLELIT GIFT ROOM) */}
      {(viewState === 'locked' || viewState === 'ready_to_open' || viewState === 'opening') &&
        metadata && (
          <div
            className="relative min-h-[82vh] overflow-hidden"
            data-testid="recipient-room"
            data-recipient-state={viewState}
          >
            {/* Subtle atmospheric room backdrop with measured high-contrast scrim */}
            <img
              src={GIFT_ROOM_BACKDROP}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-22"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#131C18]/80 via-[#131C18]/85 to-[#131C18]" />

            <div className="relative mx-auto flex max-w-[920px] flex-col items-center px-5 py-10 text-center sm:px-8 sm:py-14">
              <p className="text-xs font-medium tracking-wide text-[#D9B675]">
                {viewState === 'locked'
                  ? 'A little something is on its way'
                  : viewState === 'opening'
                    ? 'Breaking the wax seal...'
                    : 'Your letter is ready'}
              </p>

              <h1 className="mt-2 font-display text-3xl font-semibold text-[#FAF7F2] sm:text-4xl">
                For {metadata.recipientName}
              </h1>
              <p className="mt-1.5 text-sm text-[#D6CEC2]">
                Prepared with care by {metadata.senderName}
              </p>

              {/* Central 3D/2D Interactive Package */}
              <div className="mt-7 w-full max-w-[680px] overflow-hidden rounded-2xl border border-white/12 bg-[#16211C] shadow-2xl">
                <GiftViewport
                  deliveryStyle={metadata.deliveryStyle}
                  recipientName={metadata.recipientName}
                  senderName={metadata.senderName}
                  decoration={metadata.decoration}
                  openProgress={openProgress}
                  interactive={viewState === 'ready_to_open'}
                  onSealClick={viewState === 'ready_to_open' ? handleStartOpen : undefined}
                  roomMood="gift-room"
                  className="h-[320px] sm:h-[400px]"
                />
              </div>

              {/* LOCKED COUNTDOWN */}
              {viewState === 'locked' && countdown && (
                <div className="mt-8 w-full max-w-[540px] rounded-xl border border-white/12 bg-[#1A2620]/90 p-6">
                  <div className="flex items-center justify-center gap-2 text-xs font-medium text-[#D9B675]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>This delivery opens on schedule</span>
                  </div>

                  <div
                    className="font-mono-tabular mt-4 grid grid-cols-4 gap-3 text-center"
                    aria-label={`Time remaining: ${countdown.days} days, ${countdown.hours} hours, ${countdown.minutes} minutes, ${countdown.seconds} seconds`}
                  >
                    {[
                      { val: countdown.days, label: 'Days' },
                      { val: countdown.hours, label: 'Hours' },
                      { val: countdown.minutes, label: 'Minutes' },
                      { val: countdown.seconds, label: 'Seconds' },
                    ].map((unit) => (
                      <div key={unit.label} className="rounded-lg border border-white/10 bg-[#131C18] py-3">
                        <div className="text-2xl font-semibold text-[#FAF7F2] sm:text-3xl">
                          {String(unit.val).padStart(2, '0')}
                        </div>
                        <div className="mt-1 text-[11px] text-[#A8A095]">{unit.label}</div>
                      </div>
                    ))}
                  </div>

                  <p className="mt-4 text-xs text-[#D6CEC2]">
                    Opens {formatDateInTimeZone(metadata.unlockAt, metadata.timezone)} ({metadata.timezone})
                  </p>
                  <p className="mt-1.5 text-[11px] text-[#9A9287]">
                    Protected by a server-enforced time lock. Your letter and photos stay sealed
                    until this exact moment.
                  </p>
                </div>
              )}

              {/* READY TO OPEN CTA */}
              {viewState === 'ready_to_open' && (
                <div className="mt-8 flex flex-col items-center gap-3">
                  <button
                    type="button"
                    onClick={handleStartOpen}
                    className="inline-flex items-center gap-2.5 rounded-lg bg-[#8B1E24] px-7 py-3.5 text-base font-semibold text-[#FAF7F2] shadow-lg transition-colors hover:bg-[#A1252C]"
                  >
                    <MailOpen className="h-5 w-5" aria-hidden="true" />
                    Open your Christmas delivery
                  </button>
                  <p className="text-xs text-[#B8B0A4]">
                    Tap the button or the wax seal above to unwrap your Christmas delivery.
                  </p>
                </div>
              )}

              {/* OPENING PROGRESS + SKIP BUTTON */}
              {viewState === 'opening' && (
                <div className="mt-7 flex flex-col items-center gap-3">
                  <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full bg-[#D9B675] transition-all duration-100"
                      style={{ width: `${Math.round(openProgress * 100)}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={completeOpenReveal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#1A2620] px-4 py-2 text-xs font-medium text-[#FAF7F2] hover:bg-white/10"
                  >
                    <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                    Skip animation
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

      {/* OPENED STATE: LETTER FIRST, THEN PHOTOS, USER-INITIATED AUDIO & VIRTUAL GIFTS */}
      {viewState === 'opened' && content && (
        <div
          className="mx-auto max-w-[920px] px-5 py-10 sm:px-8 sm:py-14"
          data-testid="recipient-opened"
        >
          {/* Quiet header & optional user-initiated room ambience control */}
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-[#1C1917]/10 pb-5">
            <div>
              <p className="text-xs font-medium text-[#8B1E24]">Opened Christmas delivery</p>
              <h1 className="mt-1 font-display text-2xl font-semibold text-[#1C1917] sm:text-3xl">
                For {content.recipientName}
              </h1>
            </div>

            {content.decoration.ambienceId !== 'none' && !content.decoration.attachedSong && (
              <div className="flex items-center gap-3 rounded-lg border border-[#1C1917]/12 bg-[#FFFFFF] px-3.5 py-2">
                <button
                  type="button"
                  onClick={toggleAmbience}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1C1917]"
                >
                  {ambienceOn ? (
                    <>
                      <Volume2 className="h-4 w-4 text-[#1E4635]" aria-hidden="true" />
                      Pause room sound
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-4 w-4 text-[#78716C]" aria-hidden="true" />
                      Play winter ambience
                    </>
                  )}
                </button>
                {ambienceOn && (
                  <input
                    type="range"
                    min={0.05}
                    max={0.85}
                    step={0.05}
                    value={ambienceVol}
                    aria-label="Ambience volume"
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setAmbienceVol(v);
                      ambienceRef.current?.setVolume(v);
                    }}
                    className="w-20 accent-[#1E4635]"
                  />
                )}
              </div>
            )}
          </div>

          {/* 0A. ATTACHED RETRO CASSETTE SOUNDTRACK (PLAYS WHILE READING LETTER & VIEWING GIFT) */}
          {content.decoration.attachedSong && (
            <section
              aria-label="Gift box soundtrack"
              className="mx-auto mb-9 max-w-[440px]"
            >
              <RecipientCassettePlayer
                song={content.decoration.attachedSong}
                senderName={content.senderName}
                autoPlay={true}
              />
            </section>
          )}

          {/* 0. UNWRAPPED 3D GIFT + CHRISTMAS GIFT CARD VARIATION */}
          {(content.decoration.giftItemId || content.decoration.giftCardDesign) && (
            <section
              aria-label="Your 3D Christmas gift and gift card"
              className={`mx-auto mb-10 grid max-w-[780px] gap-6 ${
                content.decoration.giftItemId ? 'md:grid-cols-2' : 'max-w-[440px]'
              }`}
            >
              {content.decoration.giftItemId && (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-[#3A2D28]/10 bg-[#FFFDFB] p-4 shadow-xs">
                  <GiftItemShowcase3D itemId={content.decoration.giftItemId} className="h-60 w-full" />
                  <div className="mt-3 text-center">
                    <div className="font-display text-lg font-semibold text-[#3A2D28]">
                      {GIFT_ITEM_MAP[content.decoration.giftItemId]?.name}
                    </div>
                    <div className="text-xs text-[#7D6C63]">Drag to inspect your 3D gift</div>
                  </div>
                </div>
              )}

              <div className="flex flex-col justify-center">
                <ChristmasGiftCardPreview
                  designId={content.decoration.giftCardDesign || 'crimson-holly'}
                  toName={content.recipientName}
                  fromName={content.senderName}
                  giftItemId={content.decoration.giftItemId}
                  giftReason={content.decoration.giftReason || undefined}
                />
              </div>
            </section>
          )}

          {/* 1. THE LETTER INSIDE THE BOX (Optional for 3D gift boxes) */}
          {content.letter.body.trim().length > 0 && (
            <LetterPaper
              recipientName={content.recipientName}
              senderName={content.senderName}
              dedication={content.dedication}
              body={content.letter.body}
              paperStyle={content.letter.paperStyle}
              letterFont={content.letter.letterFont}
              inkColor={content.letter.inkColor}
              signature={content.letter.signature}
              letterDateLabel={content.letter.letterDateLabel}
              postmarkCity={content.decoration.postmarkCity}
            />
          )}

          {/* 2. VOICE NOTE PLAYER (Strictly user-initiated, never autoplays) */}
          {audioAttachment && (
            <section
              aria-labelledby="voice-note-heading"
              className="mx-auto mt-10 max-w-[720px] rounded-xl border border-[#1C1917]/12 bg-[#FFFFFF] p-6"
            >
              <div className="flex items-center gap-2.5">
                <Music className="h-4 w-4 text-[#8B1E24]" aria-hidden="true" />
                <h2 id="voice-note-heading" className="font-display text-lg font-semibold text-[#1C1917]">
                  Voice message from {content.senderName}
                </h2>
              </div>
              <p className="mt-1 text-xs text-[#57534E]">
                Press play whenever you are ready to listen.
              </p>
              <audio
                controls
                preload="metadata"
                src={audioAttachment.url}
                className="mt-4 w-full"
              />
            </section>
          )}

          {/* 3. ENCLOSED POLAROID PHOTOGRAPHS */}
          {photos.length > 0 && (
            <section aria-labelledby="memories-heading" className="mx-auto mt-12 max-w-[720px]">
              <h2 id="memories-heading" className="font-display text-2xl font-semibold text-[#1C1917]">
                Enclosed Polaroid memories
              </h2>
              <p className="mt-1 text-xs text-[#6B5B53]">Tap any Polaroid to zoom in full-screen.</p>
              <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
                {photos.map((photo, idx) => {
                  const frame = content.decoration.photoFrameStyle || 'classic';
                  return (
                    <FramedPolaroidCard
                      key={photo.id}
                      src={photo.url}
                      frameStyle={frame}
                      caption={photo.caption}
                      alt={photo.caption || `Enclosed Polaroid ${idx + 1} from ${content.senderName}`}
                      onZoom={() =>
                        setLightboxPhoto({
                          url: photo.url,
                          caption: photo.caption,
                          frameStyle: frame,
                        })
                      }
                    />
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. VIRTUAL GIFTS / COUPONS & PROMISE CARDS */}
          {content.virtualGifts.length > 0 && (
            <section aria-labelledby="virtual-gifts-heading" className="mx-auto mt-12 max-w-[720px]">
              <div className="flex items-center gap-2">
                <Gift className="h-5 w-5 text-[#8B1E24]" aria-hidden="true" />
                <h2 id="virtual-gifts-heading" className="font-display text-2xl font-semibold text-[#1C1917]">
                  Tucked inside for you
                </h2>
              </div>
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {content.virtualGifts.map((vg) => (
                  <div
                    key={vg.id}
                    className="rounded-xl border border-[#8B1E24]/20 bg-[#FFFFFF] p-5"
                  >
                    <p className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#8B1E24]">
                      {vg.kind === 'coupon'
                        ? 'Gift Coupon'
                        : vg.kind === 'promise'
                          ? 'Personal Promise'
                          : 'Keepsake Note'}
                    </p>
                    <h3 className="mt-1.5 font-display text-xl font-semibold text-[#1C1917]">
                      {vg.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#57534E]">{vg.description}</p>
                    {vg.redeemNote && (
                      <p className="mt-3 border-t border-[#1C1917]/10 pt-2.5 text-xs text-[#78716C]">
                        {vg.redeemNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Closing action strip */}
          <div className="mx-auto mt-14 flex max-w-[720px] flex-wrap items-center justify-between gap-4 border-t border-[#1C1917]/10 pt-6 text-xs text-[#57534E]">
            <Link
              to="/create"
              className="rounded-lg bg-[#1E4635] px-4 py-2.5 text-xs font-medium text-[#FAF7F2] hover:bg-[#163528]"
            >
              Send a Christmas delivery back
            </Link>
            <Link
              to={`/report?type=gift&id=${encodeURIComponent(content.publicId)}`}
              className="inline-flex items-center gap-1.5 text-[#78716C] hover:text-[#1C1917] hover:underline"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Report abuse
            </Link>
          </div>
        </div>
      )}

      {/* Full-Screen Polaroid Zoom Lightbox */}
      <PolaroidLightboxModal
        open={Boolean(lightboxPhoto)}
        src={lightboxPhoto?.url ?? null}
        frameStyle={lightboxPhoto?.frameStyle ?? 'classic'}
        caption={lightboxPhoto?.caption ?? ''}
        onClose={() => setLightboxPhoto(null)}
      />
    </SiteLayout>
  );
}
