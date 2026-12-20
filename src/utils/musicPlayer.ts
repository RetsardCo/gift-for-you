import { useEffect, useState } from 'react';
import type { AttachedSong, MusicTrackItem } from '../../shared/types';
import { resolveMusicPreview } from './api';

export interface ActiveMusicTrack {
  trackId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl?: string;
  explicit?: boolean;
  source: 'deezer' | 'itunes';
}

export interface MusicPlayerSnapshot {
  track: ActiveMusicTrack | null;
  isPlaying: boolean;
  isLoading: boolean;
  isMuted: boolean;
  currentTime: number;
  duration: number;
  error: string | null;
}

const DEFAULT_FALLBACK_TRACK: ActiveMusicTrack = {
  trackId: '63760224',
  title: 'Christmas in Our Hearts',
  artist: 'Jose Mari Chan',
  artworkUrl: '',
  source: 'deezer',
};

type Listener = () => void;

class SharedMusicController {
  private audio: HTMLAudioElement | null = null;
  private listeners = new Set<Listener>();
  private loadSeq = 0;
  private snapshot: MusicPlayerSnapshot = {
    track: DEFAULT_FALLBACK_TRACK,
    isPlaying: false,
    isLoading: false,
    isMuted: false,
    currentTime: 0,
    duration: 30,
    error: null,
  };

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'auto';
      el.loop = true;
      el.crossOrigin = 'anonymous';
      el.addEventListener('timeupdate', () => {
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 30;
        this.update({ currentTime: el.currentTime, duration: dur });
      });
      el.addEventListener('loadedmetadata', () => {
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 30;
        this.update({ duration: dur });
      });
      el.addEventListener('playing', () => {
        this.update({ isPlaying: true, isLoading: false, error: null });
      });
      el.addEventListener('pause', () => {
        this.update({ isPlaying: false });
      });
      el.addEventListener('ended', () => {
        this.update({ isPlaying: false, currentTime: 0 });
      });
      el.addEventListener('error', () => {
        this.update({
          isPlaying: false,
          isLoading: false,
          error: 'Could not stream preview right now. Tap play to retry.',
        });
      });
      this.audio = el;
    }
    return this.audio;
  }

  private update(patch: Partial<MusicPlayerSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): MusicPlayerSnapshot => this.snapshot;

  /**
   * Call synchronously inside a user tap/click handler (e.g. "Open your Christmas delivery")
   * before awaiting preview resolution so mobile & desktop browsers permit autoplay.
   */
  primeForUserGesture() {
    const el = this.ensureAudio();
    if (!el) return;
    // Play a tiny silent data URI or warm the element inside the user gesture
    if (!el.src) {
      el.src =
        'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    }
    el.muted = this.snapshot.isMuted;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Ignore silent warm-up rejections
      });
    }
  }

  setSelectedTrackWithoutPlaying(track: ActiveMusicTrack) {
    this.update({ track, error: null });
  }

  async playTrack(track: ActiveMusicTrack, options?: { fromUserGesture?: boolean }): Promise<void> {
    const seq = ++this.loadSeq;
    const el = this.ensureAudio();
    if (!el) return;

    if (options?.fromUserGesture) {
      this.primeForUserGesture();
    }

    this.update({
      track,
      isLoading: true,
      error: null,
      currentTime: 0,
      duration: 30,
    });

    let streamUrl = track.previewUrl || '';
    let resolvedArtwork = track.artworkUrl || '';
    let resolvedTrackId = track.trackId;
    let resolvedSource = track.source;

    if (!streamUrl) {
      try {
        const res = await resolveMusicPreview({
          trackId: /^\d+$/.test(track.trackId) ? track.trackId : undefined,
          source: track.source,
          title: track.title,
          artist: track.artist,
        });
        streamUrl = res.previewUrl;
        if (!resolvedArtwork && res.artworkUrl) resolvedArtwork = res.artworkUrl;
        if (res.trackId) resolvedTrackId = res.trackId;
        resolvedSource = res.source;
      } catch {
        if (seq !== this.loadSeq) return;
        this.update({
          isLoading: false,
          isPlaying: false,
          error: '30-second preview is currently unavailable for this song.',
        });
        return;
      }
    }

    if (seq !== this.loadSeq) return;
    if (!streamUrl) {
      this.update({
        isLoading: false,
        isPlaying: false,
        error: 'No 30-second preview found for this track.',
      });
      return;
    }

    const updatedTrack: ActiveMusicTrack = {
      ...track,
      trackId: resolvedTrackId,
      source: resolvedSource,
      artworkUrl: resolvedArtwork,
      previewUrl: streamUrl,
    };

    this.update({ track: updatedTrack });

    try {
      el.pause();
      el.src = streamUrl;
      el.currentTime = 0;
      el.muted = this.snapshot.isMuted;
      el.load();
      await el.play();
      if (seq !== this.loadSeq) return;
      this.update({ isPlaying: true, isLoading: false, error: null });
    } catch {
      if (seq !== this.loadSeq) return;
      // If a cached Deezer preview URL expired, resolve a fresh one once
      if (track.previewUrl) {
        try {
          const fresh = await resolveMusicPreview({
            trackId: /^\d+$/.test(track.trackId) ? track.trackId : undefined,
            source: track.source,
            title: track.title,
            artist: track.artist,
          });
          if (seq !== this.loadSeq) return;
          el.src = fresh.previewUrl;
          el.currentTime = 0;
          el.load();
          await el.play();
          if (seq !== this.loadSeq) return;
          this.update({
            track: { ...updatedTrack, previewUrl: fresh.previewUrl },
            isPlaying: true,
            isLoading: false,
            error: null,
          });
          return;
        } catch {
          // Fall through to gentle tap-to-play message
        }
      }
      this.update({
        isPlaying: false,
        isLoading: false,
        error: 'Tap Play on the cassette to start the song.',
      });
    }
  }

  async togglePlayPause(): Promise<void> {
    const el = this.ensureAudio();
    if (!el) return;
    if (this.snapshot.isPlaying) {
      el.pause();
      this.update({ isPlaying: false });
      return;
    }
    const current = this.snapshot.track ?? DEFAULT_FALLBACK_TRACK;
    if (el.src && !el.src.startsWith('data:') && current.previewUrl && el.src === current.previewUrl) {
      try {
        await el.play();
        this.update({ isPlaying: true, error: null });
        return;
      } catch {
        // Re-resolve below
      }
    }
    await this.playTrack(current, { fromUserGesture: true });
  }

  pause() {
    this.loadSeq += 1;
    if (this.audio) {
      this.audio.pause();
    }
    this.update({ isPlaying: false, isLoading: false });
  }

  restart() {
    const el = this.ensureAudio();
    if (!el) return;
    if (el.src && !el.src.startsWith('data:')) {
      el.currentTime = 0;
      this.update({ currentTime: 0 });
      el.play().catch(() => {
        // ignore
      });
    } else if (this.snapshot.track) {
      void this.playTrack(this.snapshot.track, { fromUserGesture: true });
    }
  }

  seek(seconds: number) {
    const el = this.ensureAudio();
    const dur = this.snapshot.duration || 30;
    const clamped = Math.max(0, Math.min(dur, seconds));
    if (el && el.src && !el.src.startsWith('data:')) {
      el.currentTime = clamped;
    }
    this.update({ currentTime: clamped });
  }

  toggleMute() {
    const nextMuted = !this.snapshot.isMuted;
    if (this.audio) {
      this.audio.muted = nextMuted;
    }
    this.update({ isMuted: nextMuted });
  }
}

export const sharedMusicPlayer = new SharedMusicController();

export function useSharedMusicPlayer(): MusicPlayerSnapshot {
  const [snap, setSnap] = useState<MusicPlayerSnapshot>(() => sharedMusicPlayer.getSnapshot());
  useEffect(() => {
    return sharedMusicPlayer.subscribe(() => {
      setSnap(sharedMusicPlayer.getSnapshot());
    });
  }, []);
  return snap;
}

export function trackToAttachedSong(track: ActiveMusicTrack | MusicTrackItem): AttachedSong {
  const safeId = /^\d{1,20}$/.test(track.trackId) ? track.trackId : '63760224';
  return {
    trackId: safeId,
    title: track.title.slice(0, 120),
    artist: track.artist.slice(0, 100),
    artworkUrl: track.artworkUrl || '',
    explicit: Boolean(track.explicit),
    source: track.source === 'itunes' ? 'itunes' : 'deezer',
  };
}

export function attachedSongToActiveTrack(song: AttachedSong): ActiveMusicTrack {
  return {
    trackId: song.trackId,
    title: song.title,
    artist: song.artist,
    artworkUrl: song.artworkUrl || '',
    explicit: Boolean(song.explicit),
    source: song.source === 'itunes' ? 'itunes' : 'deezer',
  };
}

export function formatMusicTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
