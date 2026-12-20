import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  Loader2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Search,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AttachedSong, MusicCatalogTab, MusicTrackItem } from '../../shared/types';
import { fetchMusicCatalog, searchMusic } from '../utils/api';
import {
  attachedSongToActiveTrack,
  formatMusicTime,
  sharedMusicPlayer,
  trackToAttachedSong,
  useSharedMusicPlayer,
  type ActiveMusicTrack,
} from '../utils/musicPlayer';

const CATALOG_TABS: Array<{ id: MusicCatalogTab; label: string }> = [
  { id: 'for-you', label: 'FOR YOU' },
  { id: 'pasko', label: 'PASKO' },
  { id: 'memes', label: 'MEMES' },
  { id: 'trending', label: 'TRENDING' },
];

/**
 * Album art thumbnail with safe cross-origin policy and warm crimson-brass fallback.
 */
function AlbumArtThumb({
  src,
  title,
  sizeClass = 'h-11 w-11',
}: {
  src?: string;
  title: string;
  sizeClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} relative shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-[#B81F30] to-[#7D1422] flex items-center justify-center border border-[#E2BA5A]/50 shadow-inner`}
        aria-hidden="true"
      >
        <Music2 className="h-4 w-4 text-[#FCE9B6]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${title} cover`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-xl object-cover bg-[#EFE8DF] border border-[#C99A3B]/25`}
      loading="lazy"
    />
  );
}

/**
 * Ornate Golden Butterfly Wind-Up Key SVG that gently turns while the holiday music box plays.
 */
function BrassWindUpKeySvg({
  spinning,
  className = 'h-7 w-7',
}: {
  spinning: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 36 36"
      className={`${className} shrink-0 ${spinning ? 'animate-spin-key' : ''}`}
      fill="none"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="4.2" fill="#D49E35" stroke="#8F6314" strokeWidth="1.5" />
      <circle cx="18" cy="8.5" r="5.5" fill="none" stroke="#E5B952" strokeWidth="3.2" />
      <circle cx="18" cy="27.5" r="5.5" fill="none" stroke="#E5B952" strokeWidth="3.2" />
      <circle cx="18" cy="8.5" r="5.5" fill="none" stroke="#9A6B19" strokeWidth="1" />
      <circle cx="18" cy="27.5" r="5.5" fill="none" stroke="#9A6B19" strokeWidth="1" />
      <circle cx="18" cy="18" r="1.7" fill="#FFF3C8" />
    </svg>
  );
}

/**
 * Animated 3-bar golden chime equalizer indicator for active playback.
 */
function GoldenChimeBars({ className = 'h-3.5' }: { className?: string }) {
  return (
    <span className={`inline-flex items-end gap-[2.5px] ${className}`} aria-hidden="true">
      <span className="h-full w-[3px] origin-bottom rounded-full bg-[#F7D77E] animate-chime-bar-1" />
      <span className="h-full w-[3px] origin-bottom rounded-full bg-[#FFF2C4] animate-chime-bar-2" />
      <span className="h-full w-[3px] origin-bottom rounded-full bg-[#E5B34B] animate-chime-bar-3" />
    </span>
  );
}

/**
 * Corner brass filigree ornament for the lacquered Wind-Up Holiday Music Box case.
 */
function BrassCornerAccent({ className }: { className: string }) {
  return (
    <span
      className={`pointer-events-none absolute h-3 w-3 border-[#E5BC5E]/70 ${className}`}
      aria-hidden="true"
    />
  );
}

/**
 * Original Gift For You Bottom-Right Launcher:
 * Tactile Crimson Lacquer & Antique Brass Wind-Up Holiday Music Box Medallion
 * with a protruding golden butterfly wind-up key on the right edge and animated chime bars.
 */
export function HolidayMusicBoxButton({
  isOpen,
  isPlaying,
  hasAttachedSong = false,
  onClick,
}: {
  isOpen: boolean;
  isPlaying: boolean;
  hasAttachedSong?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={isOpen ? 'Close holiday music box' : 'Open holiday music box'}
      aria-expanded={isOpen}
      data-testid="music-box-button"
      className={`group relative flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-to-br from-[#C42235] via-[#A41B2B] to-[#7B1220] p-[3px] shadow-[0_12px_28px_rgba(92,24,30,0.28)] border transition-transform hover:scale-105 active:scale-95 ${
        isOpen ? 'border-[#E6BC5A] ring-2 ring-[#D4A037]/35' : 'border-[#E2B95B]/75'
      }`}
    >
      {/* Protruding Brass Wind-Up Key on the right flank */}
      <span
        className="pointer-events-none absolute -right-2.5 top-1/2 -translate-y-1/2 drop-shadow-xs"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 18 26"
          className={`h-6 w-4 ${isPlaying ? 'animate-spin-key' : ''}`}
          fill="none"
        >
          <rect x="0" y="11" width="7" height="4" rx="1.2" fill="#C9942E" />
          <ellipse cx="11.5" cy="7.5" rx="4.5" ry="4.5" stroke="#E7BC58" strokeWidth="2.6" fill="#FAF0D0" fillOpacity="0.2" />
          <ellipse cx="11.5" cy="18.5" rx="4.5" ry="4.5" stroke="#E7BC58" strokeWidth="2.6" fill="#FAF0D0" fillOpacity="0.2" />
          <circle cx="9.5" cy="13" r="2.1" fill="#F6D884" />
        </svg>
      </span>

      {/* Warm Archival Ivory & Brushed Brass Inner Music Box Face */}
      <span className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[14px] border border-[#E5BC5E]/55 bg-[#FCF7EE]">
        {/* Tiny crimson top ribbon trim */}
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#C42235] via-[#E2B44B] to-[#1F7A4C]" />

        {/* Miniature Brass Pin Cylinder graphic inside medallion */}
        <span
          className={`mt-0.5 flex h-5 w-9 items-center justify-center rounded-md border border-[#9E6E1A]/40 bg-gradient-to-b from-[#F4DA8C] via-[#D49F38] to-[#A6741D] shadow-inner ${
            isPlaying ? 'animate-cylinder-roll' : ''
          }`}
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(255,250,224,0.85) 1px, transparent 1.2px), linear-gradient(180deg, #F4DA8C 0%, #D49F38 55%, #A6741D 100%)',
            backgroundSize: '6px 6px, 100% 100%',
          }}
        >
          {isPlaying ? (
            <GoldenChimeBars className="h-3" />
          ) : (
            <Music2 className="h-3.5 w-3.5 text-[#543408]" />
          )}
        </span>

        {/* Tiny steel music comb teeth under cylinder */}
        <span className="mt-[2px] flex items-center gap-[1.5px]" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((n) => (
            <span key={n} className="h-[3.5px] w-[2px] rounded-b bg-[#8B7D72]" />
          ))}
        </span>
      </span>

      {/* Crisp Play / Pause corner medallion */}
      <span className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-[#D4A037]/50 bg-[#FFFDF9] text-[#9E1B2A] shadow-[0_3px_10px_rgba(48,22,18,0.22)]">
        {isPlaying ? (
          <Pause className="h-3 w-3 fill-current" />
        ) : (
          <Play className="h-3 w-3 fill-current translate-x-[0.5px]" />
        )}
      </span>

      {/* Pine-emerald attached-song chime mark */}
      {hasAttachedSong && (
        <span
          title="Song tucked inside your gift box"
          className="absolute -left-1 -top-1 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-white bg-[#1F7A4C] text-white shadow-sm"
        >
          <Check className="h-2.5 w-2.5 stroke-[3]" />
        </span>
      )}
    </button>
  );
}

/** Backwards-compatible alias for HolidayMusicBoxButton */
export const VinylTurntableButton = HolidayMusicBoxButton;

/**
 * Original Heirloom Wind-Up Holiday Music Box Deck:
 * Lacquered crimson wood casing with brass filigree corners, archival ivory inner stage,
 * rotating pinned brass melody cylinder & steel comb teeth, turning butterfly wind-up key,
 * smooth brass scrubber, and tactile lacquer transport buttons.
 */
function HolidayMusicBoxDeck({
  kicker = 'HOLIDAY MUSIC BOX',
  track,
  isPlaying,
  isLoading,
  isMuted,
  currentTime,
  duration,
  error,
  onTogglePlay,
  onToggleMute,
  onSeek,
  onNext,
  onRestart,
  compact = false,
}: {
  kicker?: string;
  track: ActiveMusicTrack | null;
  isPlaying: boolean;
  isLoading: boolean;
  isMuted: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onSeek: (sec: number) => void;
  onNext?: () => void;
  onRestart?: () => void;
  compact?: boolean;
}) {
  const safeDur = duration > 0 ? duration : 30;
  const pct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  return (
    <div
      data-testid="holiday-music-box-deck"
      className={`relative overflow-hidden rounded-[22px] bg-gradient-to-b from-[#A31C2C] via-[#8F1726] to-[#74111E] text-[#2C201C] shadow-[0_14px_30px_rgba(90,22,28,0.24)] border border-[#E4BA5A]/55 ${
        compact ? 'p-3' : 'p-3.5'
      }`}
    >
      {/* Brass corner filigree brackets */}
      <BrassCornerAccent className="left-2 top-2 rounded-tl-md border-l-2 border-t-2" />
      <BrassCornerAccent className="right-2 top-2 rounded-tr-md border-r-2 border-t-2" />
      <BrassCornerAccent className="bottom-2 left-2 rounded-bl-md border-b-2 border-l-2" />
      <BrassCornerAccent className="bottom-2 right-2 rounded-br-md border-b-2 border-r-2" />

      {/* Inner Archival Ivory Silk-Lined Music Box Stage */}
      <div
        className={`relative overflow-hidden rounded-2xl border border-[#DFB962]/55 bg-[#FCF7EE] shadow-inner ${
          compact ? 'p-3' : 'p-3.5'
        }`}
      >
        {/* Top Row: Album Art + Kicker/Title/Artist + Turning Brass Wind-Up Key */}
        <div className="flex items-start gap-2.5">
          <AlbumArtThumb
            src={track?.artworkUrl}
            title={track?.title || 'Holiday Melody'}
            sizeClass={compact ? 'h-10 w-10' : 'h-11 w-11'}
          />
          <div className="min-w-0 flex-1">
            <span className="block font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[#9A7127]">
              {kicker}
            </span>
            <p className="mt-0.5 truncate font-display text-[15px] font-semibold leading-tight text-[#261B17]">
              {track?.title || 'Christmas in Our Hearts'}
            </p>
            <p className="truncate text-xs text-[#756258]">
              {track?.artist || 'Jose Mari Chan'}
            </p>
          </div>
          <div
            title={isPlaying ? 'Winding melody...' : 'Wind-up key'}
            className="flex shrink-0 flex-col items-center justify-center rounded-xl border border-[#E4C377]/60 bg-[#F8EED8] p-1"
          >
            <BrassWindUpKeySvg spinning={isPlaying} className={compact ? 'h-6 w-6' : 'h-7 w-7'} />
          </div>
        </div>

        {/* Mechanical Brass Pin Cylinder & Gleaming Steel Music Comb Window */}
        <div className="mt-3 overflow-hidden rounded-xl border border-[#C99B3B]/45 bg-[#2A1A16] p-2 shadow-inner">
          <div className="flex items-center gap-2">
            {/* Left brass axle cap */}
            <span
              className="h-6 w-2 shrink-0 rounded-l bg-gradient-to-b from-[#F5DA8D] via-[#C9922B] to-[#845912]"
              aria-hidden="true"
            />
            {/* Rotating Brushed-Brass Pin Cylinder */}
            <div className="relative h-7 flex-1 overflow-hidden rounded border border-[#8E6216] shadow-inner">
              <div
                className={`h-full w-full ${isPlaying ? 'animate-cylinder-roll' : ''}`}
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 25% 25%, #FFF6CE 1.4px, transparent 1.7px), radial-gradient(circle at 75% 65%, #FFF2B8 1.3px, transparent 1.6px), radial-gradient(circle at 50% 45%, #7D520D 1.1px, transparent 1.4px), linear-gradient(180deg, #F6DD92 0%, #D9A53E 36%, #B47F22 72%, #8A5C12 100%)',
                  backgroundSize: '18px 14px, 22px 14px, 16px 14px, 100% 100%',
                }}
              />
              {/* Specular brass highlight bar */}
              <div
                className="pointer-events-none absolute inset-x-0 top-1 h-1.5 bg-white/25"
                aria-hidden="true"
              />
              {/* Subtle progress glow sweeping gently across cylinder */}
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-[#FFF4C2]/18 transition-[width] duration-150"
                style={{ width: `${pct}%` }}
                aria-hidden="true"
              />
            </div>
            {/* Right brass axle cap */}
            <span
              className="h-6 w-2 shrink-0 rounded-r bg-gradient-to-b from-[#F5DA8D] via-[#C9922B] to-[#845912]"
              aria-hidden="true"
            />
          </div>

          {/* Tuned Steel Comb Teeth resting under the rotating brass pin cylinder */}
          <div className="mt-1.5 flex items-end justify-between gap-[3px] px-3" aria-hidden="true">
            {[11, 10, 10, 9, 9, 8, 8, 7, 7, 6, 6, 5, 5, 4].map((hPx, idx) => (
              <span
                key={idx}
                style={{ height: `${hPx}px` }}
                className={`flex-1 rounded-t-[2px] transition-colors ${
                  isPlaying && idx % 3 === Math.floor(currentTime * 3) % 3
                    ? 'bg-[#FFE79E]'
                    : 'bg-gradient-to-b from-[#ECE6DC] to-[#A69B8E]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Smooth Brass Scrubber & Tabular Timestamps */}
        <div className="mt-2.5">
          <input
            type="range"
            min={0}
            max={Math.max(1, Math.round(safeDur))}
            step={0.5}
            value={Math.min(safeDur, currentTime)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="Seek song preview position"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[#E5DACB] accent-[#B37D22]"
          />
          <div className="mt-1 flex items-center justify-between font-mono-tabular text-[11px] text-[#7D6C61]">
            <span>{formatMusicTime(currentTime)}</span>
            <span>{formatMusicTime(safeDur)}</span>
          </div>
        </div>

        {error && (
          <p className="mt-1.5 rounded-lg bg-[#FCECEE] px-2.5 py-1 text-[11px] font-medium text-[#A82032]">
            {error}
          </p>
        )}
      </div>

      {/* Bottom Brass-Trimmed Transport Plinth */}
      <div className="mt-2.5 flex items-center justify-center gap-3.5">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute music' : 'Mute music'}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5BC5E]/40 bg-[#62101A]/75 text-[#FDF4E3] transition hover:bg-[#520D15] active:scale-95"
        >
          {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause song' : 'Play song'}
          data-testid="music-box-play-button"
          className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#FCE5A6] bg-gradient-to-b from-[#F2CA66] to-[#C88E24] text-[#3B1E08] shadow-[0_6px_16px_rgba(40,12,10,0.35)] transition hover:brightness-105 active:scale-95"
        >
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="h-5 w-5 fill-current" />
          ) : (
            <Play className="h-5 w-5 fill-current translate-x-[1px]" />
          )}
        </button>

        {onNext ? (
          <button
            type="button"
            onClick={onNext}
            aria-label="Next song"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5BC5E]/40 bg-[#62101A]/75 text-[#FDF4E3] transition hover:bg-[#520D15] active:scale-95"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onRestart}
            aria-label="Restart song"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5BC5E]/40 bg-[#62101A]/75 text-[#FDF4E3] transition hover:bg-[#520D15] active:scale-95"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Floating Gift For You Holiday Music Box Widget (Medallion Launcher + Wind-Up Music Box Drawer).
 * Supports browsing curated tabs (For You, Pasko, Memes, Trending), live search,
 * 30-second previews from Deezer + Apple Music PH chart, and tucking the selected song
 * directly inside the sender's gift box as a 3D Miniature Wind-Up Holiday Music Box.
 */
export function BackgroundMusicWidget({
  attachedSong,
  onAttachSong,
  externalOpen,
  onExternalOpenChange,
  attachCtaLabel = 'Put a song in the box with the gifts',
}: {
  attachedSong?: AttachedSong | null;
  onAttachSong?: (song: AttachedSong | null) => void;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
  attachCtaLabel?: string;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      setInternalOpen(next);
      onExternalOpenChange?.(next);
    },
    [onExternalOpenChange]
  );

  const player = useSharedMusicPlayer();
  const [activeTab, setActiveTab] = useState<MusicCatalogTab>('for-you');
  const [searchQuery, setSearchQuery] = useState('');
  const [tabCache, setTabCache] = useState<Partial<Record<MusicCatalogTab, MusicTrackItem[]>>>({});
  const [searchResults, setSearchResults] = useState<MusicTrackItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Load curated tab catalog when drawer opens or tab switches
  useEffect(() => {
    if (!isOpen) return;
    if (searchQuery.trim().length > 0) return;
    if (tabCache[activeTab] && tabCache[activeTab]!.length > 0) return;

    let cancelled = false;
    setLoadingList(true);
    setListError(null);
    fetchMusicCatalog(activeTab)
      .then((tracks) => {
        if (cancelled) return;
        setTabCache((prev) => ({ ...prev, [activeTab]: tracks }));
        if (!player.isPlaying && tracks.length > 0 && (!player.track || !player.track.artworkUrl)) {
          sharedMusicPlayer.setSelectedTrackWithoutPlaying({
            trackId: tracks[0].trackId,
            title: tracks[0].title,
            artist: tracks[0].artist,
            artworkUrl: tracks[0].artworkUrl,
            previewUrl: tracks[0].previewUrl || undefined,
            explicit: tracks[0].explicit,
            source: tracks[0].source,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setListError('Could not load songs right now. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeTab, searchQuery, tabCache, player.isPlaying, player.track]);

  // Debounced live search via server Deezer/iTunes proxy
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      return;
    }

    let cancelled = false;
    setLoadingList(true);
    setListError(null);
    const timer = window.setTimeout(() => {
      searchMusic(trimmed)
        .then((tracks) => {
          if (!cancelled) setSearchResults(tracks);
        })
        .catch(() => {
          if (!cancelled) setListError('Search failed. Please try another song or artist.');
        })
        .finally(() => {
          if (!cancelled) setLoadingList(false);
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, searchQuery]);

  const visibleTracks = useMemo(() => {
    if (searchQuery.trim().length > 0) return searchResults;
    return tabCache[activeTab] ?? [];
  }, [searchQuery, searchResults, tabCache, activeTab]);

  const handleSelectTrack = useCallback((item: MusicTrackItem) => {
    void sharedMusicPlayer.playTrack(
      {
        trackId: item.trackId,
        title: item.title,
        artist: item.artist,
        artworkUrl: item.artworkUrl,
        previewUrl: item.previewUrl || undefined,
        explicit: item.explicit,
        source: item.source,
      },
      { fromUserGesture: true }
    );
  }, []);

  const handleNextTrack = useCallback(() => {
    if (visibleTracks.length === 0) return;
    const idx = visibleTracks.findIndex(
      (t) =>
        t.trackId === player.track?.trackId ||
        (t.title === player.track?.title && t.artist === player.track?.artist)
    );
    const nextItem = visibleTracks[(idx + 1 + visibleTracks.length) % visibleTracks.length];
    if (nextItem) handleSelectTrack(nextItem);
  }, [visibleTracks, player.track, handleSelectTrack]);

  const handleAttachCurrentToBox = useCallback(() => {
    if (!onAttachSong) return;
    const chosen = player.track ?? (visibleTracks[0] ? visibleTracks[0] : null);
    if (!chosen) return;
    onAttachSong(trackToAttachedSong(chosen));
  }, [onAttachSong, player.track, visibleTracks]);

  const isCurrentAttached = Boolean(
    attachedSong &&
      player.track &&
      (attachedSong.trackId === player.track.trackId ||
        (attachedSong.title === player.track.title && attachedSong.artist === player.track.artist))
  );

  return (
    <div className="pointer-events-none fixed bottom-[150px] right-3 z-40 flex flex-col items-end gap-2.5 sm:bottom-[142px] md:bottom-5 md:right-5 md:gap-3">
      {isOpen && (
        <section
          role="dialog"
          aria-label="Holiday music box"
          data-testid="background-music-drawer"
          className="pointer-events-auto flex max-h-[calc(100vh-226px)] w-[min(372px,calc(100vw-24px))] flex-col overflow-hidden rounded-[26px] border border-[#D8C5B2] bg-[#FFFDF9] shadow-[0_24px_56px_rgba(62,32,26,0.22)] md:max-h-[calc(100vh-110px)]"
        >
          {/* Warm Heirloom Drawer Header */}
          <div className="flex items-center justify-between px-4 pb-2.5 pt-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FCECEE] text-[#A81E2D] border border-[#C82333]/15">
                <Music2 className="h-3.5 w-3.5" />
              </span>
              <div>
                <h2 className="font-display text-[16px] font-semibold leading-none text-[#2B1F1B]">
                  Holiday music box
                </h2>
                <p className="mt-0.5 text-[11px] text-[#847267]">
                  Gift For You · Plays while reading
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close music drawer"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F3ECE4] text-[#4E4039] transition hover:bg-[#E8DDD1]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Original Wind-Up Holiday Music Box Deck */}
          <div className="px-3.5">
            <HolidayMusicBoxDeck
              kicker="HOLIDAY MUSIC BOX"
              track={player.track}
              isPlaying={player.isPlaying}
              isLoading={player.isLoading}
              isMuted={player.isMuted}
              currentTime={player.currentTime}
              duration={player.duration}
              error={player.error}
              onTogglePlay={() => void sharedMusicPlayer.togglePlayPause()}
              onToggleMute={() => sharedMusicPlayer.toggleMute()}
              onSeek={(sec) => sharedMusicPlayer.seek(sec)}
              onNext={handleNextTrack}
            />
          </div>

          {/* Put song in the box CTA row */}
          {onAttachSong && (
            <div className="px-3.5 py-2.5">
              {attachedSong ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1F7A4C]/25 bg-[#F2F8F4] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1F7A4C] text-white">
                      <Check className="h-3 w-3" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#184F33]">
                        In box: {attachedSong.title}
                      </p>
                      <p className="truncate text-[10px] text-[#4C7C65]">{attachedSong.artist}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!isCurrentAttached && player.track && (
                      <button
                        type="button"
                        onClick={handleAttachCurrentToBox}
                        className="rounded-lg bg-[#1F7A4C] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#17613B]"
                      >
                        Use playing
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAttachSong(null)}
                      aria-label="Remove song from box"
                      className="rounded-lg p-1.5 text-[#7A6B63] hover:bg-black/5 hover:text-[#B83B54]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleAttachCurrentToBox}
                  data-testid="attach-song-to-box-button"
                  className="group flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DFC9A4] bg-[#FBF4E7] py-2 text-center text-[13px] font-semibold text-[#6E4915] transition hover:border-[#C99B3B] hover:bg-[#F7EBCE] hover:text-[#4E310A]"
                >
                  <span>{attachCtaLabel}</span>
                  <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
            </div>
          )}

          {/* Subtle Brass Hairline Ribbon Divider */}
          <div className="px-4" aria-hidden="true">
            <div className="h-px w-full bg-gradient-to-r from-transparent via-[#D4A037]/55 to-transparent" />
          </div>

          {/* Search Bar + 4 Curated Tabs */}
          <div className="px-3.5 pt-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8B7F]" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs or artists"
                aria-label="Search songs or artists"
                className="w-full rounded-xl border border-[#E7DDD2] bg-[#F6F1EA] py-2 pl-9 pr-8 text-sm text-[#261B17] placeholder:text-[#8E7F75] focus:border-[#C99636] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D4A037]/25"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#8E7F75] hover:text-[#261B17]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {!searchQuery.trim() && (
              <div
                role="tablist"
                aria-label="Music categories"
                className="mt-2.5 flex items-center gap-4 border-b border-[#EAE0D5]"
              >
                {CATALOG_TABS.map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(t.id)}
                      className={`pb-2 font-mono-tabular text-[11px] font-bold tracking-[0.08em] transition whitespace-nowrap ${
                        active
                          ? 'border-b-2 border-[#A81E2D] text-[#A81E2D]'
                          : 'text-[#8C7C72] hover:text-[#3A2D28]'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Scrollable Numbered Track List */}
          <div className="min-h-[160px] flex-1 overflow-y-auto px-2 py-1.5">
            {loadingList ? (
              <div className="space-y-2 p-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 animate-pulse"
                  >
                    <div className="h-3 w-5 rounded bg-[#EAE3DA]" />
                    <div className="h-11 w-11 rounded-xl bg-[#EAE3DA]" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-3/4 rounded bg-[#EAE3DA]" />
                      <div className="h-3 w-1/2 rounded bg-[#F0EAE2]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : listError ? (
              <div className="px-4 py-8 text-center text-xs text-[#8C7B72]">
                <p>{listError}</p>
              </div>
            ) : visibleTracks.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#8C7B72]">
                <p>No songs found for &ldquo;{searchQuery}&rdquo;. Try another artist or holiday title.</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#EFE7DD]">
                {visibleTracks.map((track, idx) => {
                  const isActive =
                    player.track?.trackId === track.trackId ||
                    (player.track?.title === track.title && player.track?.artist === track.artist);
                  const isAttachedThis =
                    attachedSong?.trackId === track.trackId ||
                    (attachedSong?.title === track.title && attachedSong?.artist === track.artist);
                  const rowNum = String(idx + 1).padStart(2, '0');

                  return (
                    <li key={`${track.source}-${track.trackId}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectTrack(track)}
                        className={`group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${
                          isActive ? 'bg-[#FDF4E7]' : 'hover:bg-[#F8F3EC]'
                        }`}
                      >
                        <span
                          className={`w-5 shrink-0 font-mono-tabular text-[11px] font-semibold ${
                            isActive ? 'text-[#A81E2D]' : 'text-[#A09186]'
                          }`}
                        >
                          {rowNum}
                        </span>

                        <div className="relative">
                          <AlbumArtThumb src={track.artworkUrl} title={track.title} />
                          {isActive && player.isPlaying && (
                            <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-[#4E1118]/55">
                              <GoldenChimeBars className="h-4" />
                            </span>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-[13.5px] font-bold leading-snug ${
                              isActive ? 'text-[#A81E2D]' : 'text-[#241A16]'
                            }`}
                          >
                            {track.title}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#7B6B62]">
                            {track.rank && (
                              <span className="font-mono-tabular font-bold text-[#B82032]">
                                #{track.rank}
                              </span>
                            )}
                            <span className="truncate">{track.artist}</span>
                            {track.explicit && (
                              <span className="shrink-0 font-mono-tabular text-[10px] font-semibold text-[#8C7B70]">
                                · SPG
                              </span>
                            )}
                          </div>
                        </div>

                        {isAttachedThis && (
                          <span
                            title="Inside gift box"
                            className="shrink-0 font-mono-tabular text-[10px] font-semibold text-[#1F7A4C]"
                          >
                            In box
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Required Attribution Footer */}
          <div className="border-t border-[#ECE2D7] bg-[#FAF5EE] px-4 py-2 text-[11px] text-[#84766C]">
            30-second previews from{' '}
            <span className="underline decoration-black/25 underline-offset-2">Deezer</span>
            {' · '}
            Trending chart from{' '}
            <span className="underline decoration-black/25 underline-offset-2">Apple Music</span>
          </div>
        </section>
      )}

      {/* Bottom-Right Wind-Up Holiday Music Box Medallion Launcher */}
      <div className="pointer-events-auto pr-1.5">
        <HolidayMusicBoxButton
          isOpen={isOpen}
          isPlaying={player.isPlaying}
          hasAttachedSong={Boolean(attachedSong)}
          onClick={() => setOpen(!isOpen)}
        />
      </div>
    </div>
  );
}

/**
 * Compact Wind-Up Holiday Music Box Player displayed when a recipient unwraps a Single Gift Box,
 * opens a Tree Room gift, or unwraps a Secret Box with an attached song.
 */
export function RecipientCassettePlayer({
  song,
  senderName,
  autoPlay = false,
  compact = false,
}: {
  song: AttachedSong;
  senderName?: string;
  autoPlay?: boolean;
  compact?: boolean;
}) {
  const player = useSharedMusicPlayer();
  const autoTriggeredRef = useRef<string | null>(null);

  const isThisTrackLoaded =
    player.track?.trackId === song.trackId &&
    player.track?.title === song.title;

  useEffect(() => {
    if (!autoPlay) return;
    const key = `${song.trackId}:${song.title}`;
    if (autoTriggeredRef.current === key) return;
    autoTriggeredRef.current = key;
    void sharedMusicPlayer.playTrack(attachedSongToActiveTrack(song), {
      fromUserGesture: false,
    });
  }, [autoPlay, song]);

  const activeTrack = isThisTrackLoaded && player.track ? player.track : attachedSongToActiveTrack(song);
  const isPlayingThis = isThisTrackLoaded && player.isPlaying;
  const isLoadingThis = isThisTrackLoaded && player.isLoading;

  const handleTogglePlay = () => {
    if (isThisTrackLoaded) {
      void sharedMusicPlayer.togglePlayPause();
    } else {
      void sharedMusicPlayer.playTrack(attachedSongToActiveTrack(song), { fromUserGesture: true });
    }
  };

  return (
    <div data-testid="recipient-cassette-player" className="w-full">
      <HolidayMusicBoxDeck
        kicker={senderName ? `MELODY FROM ${senderName.toUpperCase().slice(0, 18)}` : 'GIFT FOR YOU · MUSIC BOX'}
        track={activeTrack}
        isPlaying={isPlayingThis}
        isLoading={isLoadingThis}
        isMuted={player.isMuted}
        currentTime={isThisTrackLoaded ? player.currentTime : 0}
        duration={isThisTrackLoaded ? player.duration : 30}
        error={isThisTrackLoaded ? player.error : null}
        onTogglePlay={handleTogglePlay}
        onToggleMute={() => sharedMusicPlayer.toggleMute()}
        onSeek={(sec) => {
          if (isThisTrackLoaded) sharedMusicPlayer.seek(sec);
        }}
        onRestart={() => {
          if (isThisTrackLoaded) sharedMusicPlayer.restart();
          else void sharedMusicPlayer.playTrack(attachedSongToActiveTrack(song), { fromUserGesture: true });
        }}
        compact={compact}
      />
    </div>
  );
}

/**
 * Compact inline song attachment picker for Tree Room "Add Gift Box" modal and Secret Box form.
 * Styled to match the warm crimson-and-brass Holiday Music Box identity.
 */
export function BoxSongInlinePicker({
  attachedSong,
  onChange,
}: {
  attachedSong: AttachedSong | null;
  onChange: (song: AttachedSong | null) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<MusicCatalogTab>('pasko');
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState<MusicTrackItem[]>([]);
  const [loading, setLoading] = useState(false);
  const player = useSharedMusicPlayer();

  useEffect(() => {
    if (!expanded) return;
    let cancelled = false;
    setLoading(true);
    const trimmed = query.trim();
    const timer = window.setTimeout(
      () => {
        const req = trimmed ? searchMusic(trimmed) : fetchMusicCatalog(tab);
        req
          .then((res) => {
            if (!cancelled) setTracks(res);
          })
          .catch(() => {
            if (!cancelled) setTracks([]);
          })
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      },
      trimmed ? 300 : 0
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [expanded, tab, query]);

  return (
    <div className="rounded-2xl border border-[#DFC9A4] bg-[#FCF6EC] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E4BA5A]/60 bg-gradient-to-br from-[#B81F30] to-[#7D1422] text-[#FCE7B0] shadow-xs">
            <Music2 className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#3A2D28]">Holiday Music Box Song (Optional)</p>
            <p className="text-[11px] text-[#7A6B62]">
              Plays automatically when they open your gift or read your letter
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="rounded-lg border border-[#D8BE94] bg-white px-2.5 py-1 text-xs font-semibold text-[#5E3F12] hover:bg-[#FAF1E0]"
        >
          {expanded ? 'Hide songs' : attachedSong ? 'Change song' : 'Choose song'}
        </button>
      </div>

      {attachedSong && (
        <div className="mt-2.5 flex items-center justify-between gap-2.5 rounded-xl border border-[#1F7A4C]/25 bg-white px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlbumArtThumb src={attachedSong.artworkUrl} title={attachedSong.title} sizeClass="h-9 w-9" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#241A16]">{attachedSong.title}</p>
              <p className="truncate text-[11px] text-[#6E625A]">{attachedSong.artist}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (player.track?.trackId === attachedSong.trackId && player.isPlaying) {
                  sharedMusicPlayer.pause();
                } else {
                  void sharedMusicPlayer.playTrack(attachedSongToActiveTrack(attachedSong), {
                    fromUserGesture: true,
                  });
                }
              }}
              aria-label="Preview attached song"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#A81E2D] text-white"
            >
              {player.track?.trackId === attachedSong.trackId && player.isPlaying ? (
                <Pause className="h-3 w-3 fill-current" />
              ) : (
                <Play className="h-3 w-3 fill-current translate-x-[0.5px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label="Remove attached song"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#7A6B62] hover:bg-black/5 hover:text-[#B83B54]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {expanded && (
        <div className="mt-3 space-y-2.5 rounded-xl border border-[#E5D7C5] bg-white p-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9B8F86]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search songs or artists..."
              className="w-full rounded-lg border border-[#EAE0D5] bg-[#F6F1EA] py-1.5 pl-8 pr-3 text-xs text-[#241A16] placeholder:text-[#8E837A] focus:border-[#C99636] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D4A037]/25"
            />
          </div>

          {!query.trim() && (
            <div className="flex items-center gap-3 border-b border-[#EFE7DD]">
              {CATALOG_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`pb-1.5 font-mono-tabular text-[10px] font-bold tracking-wider ${
                    tab === t.id
                      ? 'border-b-2 border-[#A81E2D] text-[#A81E2D]'
                      : 'text-[#8C8077] hover:text-[#3A2D28]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          <div className="max-h-44 overflow-y-auto divide-y divide-[#F2EAE0]">
            {loading ? (
              <div className="py-5 text-center text-xs text-[#8C7B72]">Loading tracks...</div>
            ) : tracks.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#8C7B72]">No tracks found.</div>
            ) : (
              tracks.slice(0, 10).map((item, idx) => {
                const selected =
                  attachedSong?.trackId === item.trackId ||
                  (attachedSong?.title === item.title && attachedSong?.artist === item.artist);
                const playingThis = player.track?.trackId === item.trackId && player.isPlaying;
                return (
                  <div
                    key={`${item.source}-${item.trackId}-${idx}`}
                    className="flex items-center gap-2 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (playingThis) sharedMusicPlayer.pause();
                        else {
                          void sharedMusicPlayer.playTrack(
                            {
                              trackId: item.trackId,
                              title: item.title,
                              artist: item.artist,
                              artworkUrl: item.artworkUrl,
                              previewUrl: item.previewUrl || undefined,
                              explicit: item.explicit,
                              source: item.source,
                            },
                            { fromUserGesture: true }
                          );
                        }
                      }}
                      aria-label={`Preview ${item.title}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5EDE2] text-[#6E4915] hover:bg-[#A81E2D] hover:text-white"
                    >
                      {playingThis ? (
                        <Pause className="h-3 w-3 fill-current" />
                      ) : (
                        <Play className="h-3 w-3 fill-current translate-x-[0.5px]" />
                      )}
                    </button>
                    <AlbumArtThumb src={item.artworkUrl} title={item.title} sizeClass="h-8 w-8" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-[#241A16]">{item.title}</p>
                      <p className="truncate text-[11px] text-[#7B6F66]">
                        {item.rank ? `#${item.rank} ` : ''}
                        {item.artist}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(trackToAttachedSong(item));
                        setExpanded(false);
                      }}
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        selected
                          ? 'bg-[#1F7A4C] text-white'
                          : 'bg-[#A81E2D] text-white hover:bg-[#8C1825]'
                      }`}
                    >
                      {selected ? 'Added' : 'Add'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
          <p className="text-[10px] text-[#8B7F76]">
            30-second previews from Deezer · Trending chart from Apple Music
          </p>
        </div>
      )}
    </div>
  );
}
