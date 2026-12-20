import type { AttachedSong, MusicCatalogTab, MusicTrackItem } from '../shared/types';

const ALLOWED_UPSTREAM_HOSTS = new Set([
  'api.deezer.com',
  'rss.applemarketingtools.com',
  'itunes.apple.com',
]);

const ALLOWED_ARTWORK_HOST_SUFFIXES = [
  'dzcdn.net',
  'mzstatic.com',
  'deezer.com',
  'apple.com',
];

export function sanitizeArtworkUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    const ok = ALLOWED_ARTWORK_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
    return ok ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function sanitizePreviewUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (
      host.endsWith('.dzcdn.net') ||
      host.endsWith('.mzstatic.com') ||
      host.endsWith('.apple.com')
    ) {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function validateTrackId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\d{1,20}$/.test(trimmed)) return null;
  return trimmed;
}

export function validateSearchQuery(raw: string): string | null {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (cleaned.length < 1 || cleaned.length > 80) return null;
  return cleaned;
}

async function safeUpstreamJson<T>(urlStr: string, timeoutMs = 4500): Promise<T | null> {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_UPSTREAM_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('Blocked non-allowlisted upstream host');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(parsed.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'Accept-Language': 'en-US,en;q=0.9',
        'User-Agent': 'ChristmasPostOffice/1.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const catalogCache = new Map<string, CacheEntry<MusicTrackItem[]>>();
const searchCache = new Map<string, CacheEntry<MusicTrackItem[]>>();
const previewCache = new Map<string, CacheEntry<{ previewUrl: string; trackId: string; source: 'deezer' | 'itunes'; artworkUrl: string }>>();

interface CuratedSeed {
  query: string;
  fallbackId: string;
  title: string;
  artist: string;
  explicit?: boolean;
  rank?: number;
}

const PASKO_SEEDS: CuratedSeed[] = [
  { query: 'Christmas in Our Hearts Jose Mari Chan', fallbackId: '63760224', title: 'Christmas in Our Hearts', artist: 'Jose Mari Chan' },
  { query: 'All I Want for Christmas Is You Mariah Carey', fallbackId: '7932917', title: 'All I Want for Christmas Is You', artist: 'Mariah Carey' },
  { query: 'Thank You Ang Babait Ninyo ABS-CBN', fallbackId: '112922416', title: 'Thank You, Ang Babait Ninyo', artist: 'ABS-CBN Music All Star' },
  { query: 'Kumukutikutitap Joey Albert', fallbackId: '15037282', title: 'Kumukutikutitap', artist: 'Joey Albert' },
  { query: 'Its Beginning to Look a Lot Like Christmas Michael Buble', fallbackId: '14055930', title: "It's Beginning to Look a Lot Like Christmas", artist: 'Michael Bublé' },
  { query: 'Pasko Na Sinta Ko Gary Valenciano', fallbackId: '13288606', title: 'Pasko Na Sinta Ko', artist: 'Gary Valenciano' },
  { query: 'Star Ng Pasko ABS-CBN', fallbackId: '112922414', title: 'Bro, Ikaw ang Star ng Pasko', artist: 'ABS-CBN Music All Star' },
  { query: 'A Perfect Christmas Jose Mari Chan', fallbackId: '63760226', title: 'A Perfect Christmas', artist: 'Jose Mari Chan' },
  { query: 'Last Christmas Wham', fallbackId: '547797482', title: 'Last Christmas', artist: 'Wham!' },
  { query: 'Sana Ngayong Pasko Ariel Rivera', fallbackId: '73495736', title: 'Sana Ngayong Pasko', artist: 'Ariel Rivera' },
];

const MEMES_SEEDS: CuratedSeed[] = [
  { query: 'Pasko Ng Saya Christmas Budots', fallbackId: '2532145901', title: 'Pasko Ng Saya (Christmas Budots)', artist: 'Tamdagan Boys' },
  { query: 'Monito Monita Pasko Remix', fallbackId: '2532145902', title: 'Monito Monita (Pasko Remix)', artist: 'JXTOB' },
  { query: 'Jingle Bell Rock Bobby Helms', fallbackId: '1163599', title: 'Jingle Bell Rock', artist: 'Bobby Helms' },
  { query: 'Feliz Navidad Jose Feliciano', fallbackId: '1109731', title: 'Feliz Navidad', artist: 'José Feliciano' },
  { query: 'Rockin Around the Christmas Tree Brenda Lee', fallbackId: '2500826', title: "Rockin' Around the Christmas Tree", artist: 'Brenda Lee' },
  { query: 'The Chipmunk Song Alvin and the Chipmunks', fallbackId: '7410085', title: 'The Chipmunk Song (Christmas Don\'t Be Late)', artist: 'Alvin & The Chipmunks' },
  { query: 'Pasko Na Naman Ryan Cayabyab', fallbackId: '14582901', title: 'Pasko Na Naman', artist: 'Ryan Cayabyab Singers' },
  { query: 'Santa Tell Me Ariana Grande', fallbackId: '90860461', title: 'Santa Tell Me', artist: 'Ariana Grande' },
];

const FALLBACK_TRENDING_SEEDS: CuratedSeed[] = [
  { query: 'Multo Cup of Joe', fallbackId: '3102001', title: 'Multo', artist: 'Cup of Joe', rank: 1 },
  { query: 'Marilag Dionela', fallbackId: '3102002', title: 'Marilag', artist: 'Dionela', rank: 2 },
  { query: 'Tibok Earl Agustin', fallbackId: '3102003', title: 'Tibok', artist: 'Earl Agustin', rank: 3 },
  { query: 'Dilaw Maki', fallbackId: '3102004', title: 'Dilaw', artist: 'Maki', rank: 4 },
  { query: 'Palagi TJ Monterde', fallbackId: '3102005', title: 'Palagi', artist: 'TJ Monterde', rank: 5 },
  { query: 'Salamin Salamin BINI', fallbackId: '3102006', title: 'Salamin, Salamin', artist: 'BINI', rank: 6 },
  { query: 'Sining Dionela Jay R', fallbackId: '3102007', title: 'sining (feat. Jay R)', artist: 'Dionela', rank: 7 },
  { query: 'Tingin Cup of Joe Janine', fallbackId: '3102008', title: 'Tingin', artist: 'Cup of Joe & Janine', rank: 8 },
];

interface DeezerTrackRaw {
  id: number;
  title?: string;
  title_short?: string;
  preview?: string;
  duration?: number;
  explicit_lyrics?: boolean;
  artist?: { name?: string };
  album?: { cover_medium?: string; cover?: string; cover_small?: string };
}

interface DeezerSearchResponse {
  data?: DeezerTrackRaw[];
}

interface ITunesResultRaw {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackExplicitness?: string;
}

interface ITunesSearchResponse {
  results?: ITunesResultRaw[];
}

interface AppleRssSongRaw {
  id?: string;
  name?: string;
  artistName?: string;
  artworkUrl100?: string;
  contentAdvisoryRating?: string;
}

interface AppleRssResponse {
  feed?: {
    results?: AppleRssSongRaw[];
  };
}

function mapDeezerTrack(raw: DeezerTrackRaw, rank?: number): MusicTrackItem | null {
  if (!raw || typeof raw.id !== 'number') return null;
  const title = (raw.title_short || raw.title || '').trim();
  const artist = (raw.artist?.name || 'Unknown Artist').trim();
  if (!title) return null;
  return {
    trackId: String(raw.id),
    title: title.slice(0, 120),
    artist: artist.slice(0, 100),
    artworkUrl: sanitizeArtworkUrl(raw.album?.cover_medium || raw.album?.cover || raw.album?.cover_small || ''),
    previewUrl: sanitizePreviewUrl(raw.preview || ''),
    durationSec: 30,
    explicit: Boolean(raw.explicit_lyrics),
    source: 'deezer',
    ...(rank ? { rank } : {}),
  };
}

function mapItunesTrack(raw: ITunesResultRaw, rank?: number): MusicTrackItem | null {
  if (!raw || typeof raw.trackId !== 'number') return null;
  const title = (raw.trackName || '').trim();
  const artist = (raw.artistName || 'Unknown Artist').trim();
  if (!title) return null;
  const art = typeof raw.artworkUrl100 === 'string' ? raw.artworkUrl100.replace('100x100bb', '250x250bb') : '';
  return {
    trackId: String(raw.trackId),
    title: title.slice(0, 120),
    artist: artist.slice(0, 100),
    artworkUrl: sanitizeArtworkUrl(art),
    previewUrl: sanitizePreviewUrl(raw.previewUrl || ''),
    durationSec: 30,
    explicit: raw.trackExplicitness === 'explicit',
    source: 'itunes',
    ...(rank ? { rank } : {}),
  };
}

export async function searchMusicTracks(rawQuery: string, limit = 15): Promise<MusicTrackItem[]> {
  const query = validateSearchQuery(rawQuery);
  if (!query) return [];

  const safeLimit = Math.min(20, Math.max(1, limit));
  const cacheKey = `${query.toLowerCase()}::${safeLimit}`;
  const now = Date.now();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  // Primary: Deezer public search API (30s MP3 previews)
  const deezerUrl = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${safeLimit}`;
  const dz = await safeUpstreamJson<DeezerSearchResponse>(deezerUrl, 4500);
  const results: MusicTrackItem[] = [];
  if (dz?.data && Array.isArray(dz.data)) {
    for (const item of dz.data) {
      const mapped = mapDeezerTrack(item);
      if (mapped && mapped.previewUrl) {
        results.push(mapped);
      }
    }
  }

  // Fallback: iTunes Search API if Deezer returned empty or is unreachable
  if (results.length === 0) {
    const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&country=PH&limit=${safeLimit}`;
    const it = await safeUpstreamJson<ITunesSearchResponse>(itunesUrl, 4500);
    if (it?.results && Array.isArray(it.results)) {
      for (const item of it.results) {
        const mapped = mapItunesTrack(item);
        if (mapped && mapped.previewUrl) {
          results.push(mapped);
        }
      }
    }
  }

  if (results.length > 0) {
    searchCache.set(cacheKey, { value: results, expiresAt: now + 3 * 60_000 });
  }
  return results;
}

async function resolveSeedTrack(seed: CuratedSeed): Promise<MusicTrackItem> {
  const found = await searchMusicTracks(seed.query, 3);
  if (found.length > 0) {
    const first = found[0];
    // Preserve clean English/Tagalog artist names if upstream returns a localized non-Latin script
    const hasNonLatinArtist = /[^\u0000-\u024F\u1E00-\u1EFF]/.test(first.artist);
    return {
      ...first,
      artist: hasNonLatinArtist ? seed.artist : first.artist,
      ...(seed.rank ? { rank: seed.rank } : {}),
    };
  }
  return {
    trackId: seed.fallbackId,
    title: seed.title,
    artist: seed.artist,
    artworkUrl: '',
    previewUrl: '',
    durationSec: 30,
    explicit: Boolean(seed.explicit),
    source: 'deezer',
    ...(seed.rank ? { rank: seed.rank } : {}),
  };
}

async function fetchAppleTrendingPH(): Promise<MusicTrackItem[]> {
  const now = Date.now();
  const cached = catalogCache.get('trending');
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const rssUrl = 'https://rss.applemarketingtools.com/api/v2/ph/music/most-played/25/songs.json';
  const rss = await safeUpstreamJson<AppleRssResponse>(rssUrl, 4500);

  if (rss?.feed?.results && rss.feed.results.length > 0) {
    const items: MusicTrackItem[] = rss.feed.results.slice(0, 20).map((song, idx) => ({
      trackId: validateTrackId(song.id ?? '') ?? `apple-${idx + 1}`,
      title: (song.name || 'Untitled').trim().slice(0, 120),
      artist: (song.artistName || 'Unknown Artist').trim().slice(0, 100),
      artworkUrl: sanitizeArtworkUrl(song.artworkUrl100 || ''),
      // Preview is resolved lazily on click via /api/v1/music/resolve so tab load is instant!
      previewUrl: '',
      durationSec: 30,
      explicit: song.contentAdvisoryRating === 'Explict' || song.contentAdvisoryRating === 'Explicit',
      source: 'itunes',
      rank: idx + 1,
    }));
    catalogCache.set('trending', { value: items, expiresAt: now + 10 * 60_000 });
    return items;
  }

  // Fallback if Apple RSS is unreachable in offline environments
  const fallback: MusicTrackItem[] = FALLBACK_TRENDING_SEEDS.map((s) => ({
    trackId: s.fallbackId,
    title: s.title,
    artist: s.artist,
    artworkUrl: '',
    previewUrl: '',
    durationSec: 30,
    explicit: Boolean(s.explicit),
    source: 'deezer',
    rank: s.rank,
  }));
  catalogCache.set('trending', { value: fallback, expiresAt: now + 2 * 60_000 });
  return fallback;
}

async function fetchCuratedSeedTab(tab: 'pasko' | 'memes', seeds: CuratedSeed[]): Promise<MusicTrackItem[]> {
  const now = Date.now();
  const cached = catalogCache.get(tab);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  // Resolve top seeds in parallel with bounded concurrency (each has a 4.5s timeout)
  const settled = await Promise.all(seeds.map((seed) => resolveSeedTrack(seed)));
  catalogCache.set(tab, { value: settled, expiresAt: now + 10 * 60_000 });
  return settled;
}

export async function getMusicCatalogTab(tab: MusicCatalogTab): Promise<MusicTrackItem[]> {
  if (tab === 'trending') {
    return fetchAppleTrendingPH();
  }
  if (tab === 'pasko') {
    return fetchCuratedSeedTab('pasko', PASKO_SEEDS);
  }
  if (tab === 'memes') {
    return fetchCuratedSeedTab('memes', MEMES_SEEDS);
  }

  // 'for-you': curated interleave of beloved Pasko classics + top PH Trending chart hits
  const now = Date.now();
  const cached = catalogCache.get('for-you');
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const [paskoFull, trending] = await Promise.all([
    fetchCuratedSeedTab('pasko', PASKO_SEEDS),
    fetchAppleTrendingPH(),
  ]);
  const pasko = paskoFull.slice(0, 6);

  const blended: MusicTrackItem[] = [];
  const maxLen = Math.max(pasko.length, Math.min(trending.length, 6));
  for (let i = 0; i < maxLen; i++) {
    if (pasko[i]) blended.push(pasko[i]);
    if (trending[i]) blended.push(trending[i]);
  }
  const deduped: MusicTrackItem[] = [];
  const seen = new Set<string>();
  for (const item of blended) {
    const key = `${item.title.toLowerCase()}::${item.artist.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
  }

  catalogCache.set('for-you', { value: deduped.slice(0, 12), expiresAt: now + 10 * 60_000 });
  return deduped.slice(0, 12);
}

/**
 * Resolves a fresh, non-expired 30-second audio preview URL by trackId (Deezer or iTunes)
 * or by title + artist lookup (used for Apple Music RSS chart items and old gifts opened on Dec 25).
 */
export async function resolveFreshPreview(params: {
  trackId?: string;
  source?: 'deezer' | 'itunes';
  title?: string;
  artist?: string;
}): Promise<{ previewUrl: string; trackId: string; source: 'deezer' | 'itunes'; artworkUrl: string } | null> {
  const safeId = params.trackId ? validateTrackId(params.trackId) : null;
  const source = params.source === 'itunes' ? 'itunes' : 'deezer';
  const cacheKey = safeId
    ? `${source}:${safeId}`
    : `q:${(params.title || '').toLowerCase()}::${(params.artist || '').toLowerCase()}`;

  const now = Date.now();
  const cached = previewCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  // 1. Direct lookup by numeric Deezer track ID
  if (safeId && source === 'deezer') {
    const raw = await safeUpstreamJson<DeezerTrackRaw>(`https://api.deezer.com/track/${safeId}`, 4500);
    const mapped = raw ? mapDeezerTrack(raw) : null;
    if (mapped && mapped.previewUrl) {
      const out = {
        previewUrl: mapped.previewUrl,
        trackId: mapped.trackId,
        source: 'deezer' as const,
        artworkUrl: mapped.artworkUrl,
      };
      previewCache.set(cacheKey, { value: out, expiresAt: now + 5 * 60_000 });
      return out;
    }
  }

  // 2. Direct lookup by numeric iTunes track ID
  if (safeId && source === 'itunes') {
    const raw = await safeUpstreamJson<ITunesSearchResponse>(
      `https://itunes.apple.com/lookup?id=${safeId}&country=PH`,
      4500
    );
    const first = raw?.results?.[0];
    const mapped = first ? mapItunesTrack(first) : null;
    if (mapped && mapped.previewUrl) {
      const out = {
        previewUrl: mapped.previewUrl,
        trackId: mapped.trackId,
        source: 'itunes' as const,
        artworkUrl: mapped.artworkUrl,
      };
      previewCache.set(cacheKey, { value: out, expiresAt: now + 5 * 60_000 });
      return out;
    }
  }

  // 3. Fallback search by title + artist (prefers Deezer 30s MP3, falls back to iTunes)
  const searchStr = `${params.title || ''} ${params.artist || ''}`.trim();
  if (searchStr) {
    const found = await searchMusicTracks(searchStr, 3);
    if (found.length > 0 && found[0].previewUrl) {
      const out = {
        previewUrl: found[0].previewUrl,
        trackId: found[0].trackId,
        source: found[0].source,
        artworkUrl: found[0].artworkUrl,
      };
      previewCache.set(cacheKey, { value: out, expiresAt: now + 5 * 60_000 });
      return out;
    }
  }

  return null;
}

export function parseAttachedSongJson(raw: string | null | undefined): AttachedSong | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AttachedSong>;
    if (!parsed || typeof parsed.trackId !== 'string' || typeof parsed.title !== 'string') {
      return null;
    }
    return {
      trackId: parsed.trackId.slice(0, 32),
      title: parsed.title.slice(0, 120),
      artist: (parsed.artist || 'Unknown Artist').slice(0, 100),
      artworkUrl: sanitizeArtworkUrl(parsed.artworkUrl || ''),
      explicit: Boolean(parsed.explicit),
      source: parsed.source === 'itunes' ? 'itunes' : 'deezer',
    };
  } catch {
    return null;
  }
}
