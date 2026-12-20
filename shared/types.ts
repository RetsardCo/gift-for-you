import { z } from 'zod';
import {
  GIFT_CARD_DESIGN_IDS,
  GIFT_ITEM_IDS,
  PHOTO_FRAME_STYLE_IDS,
  ROOM_THEMES,
  type GiftCardDesignId,
  type GiftItemId,
  type PhotoFrameStyleId,
  type RoomTheme,
} from './giftCatalog';

export const DELIVERY_STYLES = ['envelope', 'parcel', 'gift_box'] as const;
export type DeliveryStyle = (typeof DELIVERY_STYLES)[number];

export const GIFT_STATUSES = ['draft', 'published', 'revoked', 'deleted', 'expired'] as const;
export type GiftStatus = (typeof GIFT_STATUSES)[number];

export const THEME_IDS = [
  'classic-red',
  'forest-pine',
  'nordic-ivory',
  'midnight-velvet',
  'kraft-post',
] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const PAPER_STYLES = [
  'warm-cream',
  'linen-ivory',
  'winter-parchment',
  'pine-frost',
  'midnight-velvet',
] as const;
export type PaperStyle = (typeof PAPER_STYLES)[number];

export const LETTER_FONTS = ['serif', 'sans', 'editorial'] as const;
export type LetterFont = (typeof LETTER_FONTS)[number];

export const INK_COLORS = ['charcoal', 'walnut', 'pine', 'crimson', 'ivory'] as const;
export type InkColor = (typeof INK_COLORS)[number];

export const RIBBON_COLORS = ['crimson', 'forest', 'antique-gold', 'ivory', 'midnight'] as const;
export type RibbonColor = (typeof RIBBON_COLORS)[number];

export const WAX_SEALS = ['pine-sprig', 'north-star', 'post-horn', 'snowflake', 'monogram'] as const;
export type WaxSealId = (typeof WAX_SEALS)[number];

export const STAMP_IDS = ['evergreen-pine', 'winter-star', 'snowy-cabin', 'north-post'] as const;
export type StampId = (typeof STAMP_IDS)[number];

export const ORNAMENT_IDS = ['none', 'pine-sprig', 'brass-bell', 'star-charm', 'dried-orange'] as const;
export type OrnamentId = (typeof ORNAMENT_IDS)[number];

export const AMBIENCE_IDS = ['none', 'fireplace', 'snowfall-chimes', 'winter-music-box'] as const;
export type AmbienceId = (typeof AMBIENCE_IDS)[number];

export const PRODUCT_LIMITS = {
  MAX_PHOTOS_PER_GIFT: 5,
  MAX_IMAGE_BYTES: 5 * 1024 * 1024, // 5 MB
  MAX_AUDIO_PER_GIFT: 1,
  MAX_AUDIO_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_AUDIO_DURATION_SECONDS: 180, // 3 minutes
  MAX_LETTER_CHARS: 10000,
  MAX_VIRTUAL_GIFTS: 4,
  DRAFT_RETENTION_DAYS: 30,
  PUBLISHED_RETENTION_DAYS_AFTER_UNLOCK: 90,
  INBOX_RETENTION_DAYS_AFTER_UNLOCK: 90,
  MAX_INBOX_CONTRIBUTIONS: 150,
} as const;

export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ALLOWED_AUDIO_MIMES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
] as const;

export const MUSIC_CATALOG_TABS = ['for-you', 'pasko', 'memes', 'trending'] as const;
export type MusicCatalogTab = (typeof MUSIC_CATALOG_TABS)[number];

export const AttachedSongSchema = z.object({
  trackId: z.string().trim().regex(/^\d{1,20}$/, 'Invalid track identifier'),
  title: z.string().trim().min(1).max(120),
  artist: z.string().trim().min(1).max(100),
  artworkUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const u = new URL(val);
          return u.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Artwork URL must be HTTPS' }
    )
    .default(''),
  explicit: z.boolean().optional().default(false),
  source: z.enum(['deezer', 'itunes']).optional().default('deezer'),
});

export type AttachedSong = z.infer<typeof AttachedSongSchema>;

export interface MusicTrackItem {
  trackId: string;
  title: string;
  artist: string;
  artworkUrl: string;
  previewUrl: string;
  durationSec: number;
  explicit: boolean;
  source: 'deezer' | 'itunes';
  rank?: number;
}

export const DecorationConfigSchema = z.object({
  paperStyle: z.enum(PAPER_STYLES).default('warm-cream'),
  letterFont: z.enum(LETTER_FONTS).default('serif'),
  inkColor: z.enum(INK_COLORS).default('charcoal'),
  signature: z.string().trim().max(80).default(''),
  letterDateLabel: z.string().trim().max(40).default('December 25'),
  ribbonColor: z.enum(RIBBON_COLORS).default('crimson'),
  waxSeal: z.enum(WAX_SEALS).default('pine-sprig'),
  stampId: z.enum(STAMP_IDS).default('evergreen-pine'),
  ornamentId: z.enum(ORNAMENT_IDS).default('pine-sprig'),
  packageColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#D86C7A'),
  ambienceId: z.enum(AMBIENCE_IDS).default('none'),
  postmarkCity: z.string().trim().max(40).default('North Post Bureau'),
  giftItemId: z.enum(GIFT_ITEM_IDS).optional(),
  giftReason: z.string().trim().max(280).default(''),
  giftCardDesign: z.enum(GIFT_CARD_DESIGN_IDS).default('crimson-holly'),
  photoFrameStyle: z.enum(PHOTO_FRAME_STYLE_IDS).default('classic'),
  attachedSong: AttachedSongSchema.nullable().optional(),
});

export type DecorationConfig = z.infer<typeof DecorationConfigSchema>;

export const VirtualGiftSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['coupon', 'promise', 'keepsake']),
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(260),
  redeemNote: z.string().trim().max(180).optional().default(''),
});

export type VirtualGift = z.infer<typeof VirtualGiftSchema>;

export const DEFAULT_DECORATION: DecorationConfig = {
  paperStyle: 'warm-cream',
  letterFont: 'serif',
  inkColor: 'charcoal',
  signature: '',
  letterDateLabel: 'December 25',
  ribbonColor: 'antique-gold',
  waxSeal: 'pine-sprig',
  stampId: 'evergreen-pine',
  ornamentId: 'pine-sprig',
  packageColor: '#D86C7A',
  ambienceId: 'none',
  postmarkCity: 'North Post Bureau',
  giftReason: '',
  giftCardDesign: 'crimson-holly',
  photoFrameStyle: 'classic',
};

export const THEME_CATALOG: Record<
  ThemeId,
  {
    name: string;
    description: string;
    packageHex: string;
    ribbon: RibbonColor;
    paper: PaperStyle;
    ink: InkColor;
    accentHex: string;
  }
> = {
  'classic-red': {
    name: 'Postmaster Crimson',
    description: 'Deep burgundy linen wrap with antique brass seal and warm cream stationery.',
    packageHex: '#8B1E24',
    ribbon: 'antique-gold',
    paper: 'warm-cream',
    ink: 'charcoal',
    accentHex: '#A67C37',
  },
  'forest-pine': {
    name: 'Evergreen Study',
    description: 'Heritage pine paper with crimson satin ribbon and linen ivory stationery.',
    packageHex: '#1E4635',
    ribbon: 'crimson',
    paper: 'linen-ivory',
    ink: 'pine',
    accentHex: '#8B1E24',
  },
  'nordic-ivory': {
    name: 'Archival Cotton',
    description: 'Uncoated cotton ivory envelope with forest ribbon and walnut ink.',
    packageHex: '#EFE8DC',
    ribbon: 'forest',
    paper: 'winter-parchment',
    ink: 'walnut',
    accentHex: '#1E4635',
  },
  'midnight-velvet': {
    name: 'Winter Midnight',
    description: 'Deep midnight indigo wrap with muted brass accents and twilight stationery.',
    packageHex: '#1A2436',
    ribbon: 'antique-gold',
    paper: 'midnight-velvet',
    ink: 'ivory',
    accentHex: '#C49A4A',
  },
  'kraft-post': {
    name: 'Kraft Parcel Bureau',
    description: 'Tactile brown postal kraft paper tied with heritage pine ribbon.',
    packageHex: '#B68F66',
    ribbon: 'forest',
    paper: 'warm-cream',
    ink: 'walnut',
    accentHex: '#1E4635',
  },
};

export const CreateGiftRequestSchema = z.object({
  recipientName: z.string().trim().min(1, 'Recipient name is required').max(80),
  senderName: z.string().trim().min(1, 'Sender name is required').max(80),
  dedication: z.string().trim().max(180).optional().default(''),
  deliveryStyle: z.enum(DELIVERY_STYLES).default('envelope'),
  themeId: z.enum(THEME_IDS).default('classic-red'),
  decoration: DecorationConfigSchema.optional(),
  letterContent: z.string().max(PRODUCT_LIMITS.MAX_LETTER_CHARS).default(''),
  virtualGifts: z.array(VirtualGiftSchema).max(PRODUCT_LIMITS.MAX_VIRTUAL_GIFTS).optional().default([]),
  unlockLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  unlockLocalTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  unlockAtUtc: z.string().datetime().optional(),
  timezone: z.string().trim().min(1).max(80).default('UTC'),
  publishNow: z.boolean().optional().default(false),
  turnstileToken: z.string().max(2048).optional(),
});

export const UpdateGiftRequestSchema = z.object({
  recipientName: z.string().trim().min(1).max(80).optional(),
  senderName: z.string().trim().min(1).max(80).optional(),
  dedication: z.string().trim().max(180).optional(),
  deliveryStyle: z.enum(DELIVERY_STYLES).optional(),
  themeId: z.enum(THEME_IDS).optional(),
  decoration: DecorationConfigSchema.partial().optional(),
  letterContent: z.string().max(PRODUCT_LIMITS.MAX_LETTER_CHARS).optional(),
  virtualGifts: z.array(VirtualGiftSchema).max(PRODUCT_LIMITS.MAX_VIRTUAL_GIFTS).optional(),
  unlockLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  unlockLocalTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  unlockAtUtc: z.string().datetime().optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  expectedVersion: z.number().int().positive().optional(),
});

export const UploadAuthorizeRequestSchema = z.object({
  mediaType: z.enum(['image', 'audio']),
  mimeType: z.string().min(3).max(80),
  byteSize: z.number().int().positive(),
  caption: z.string().trim().max(160).optional().default(''),
  durationSeconds: z.number().int().min(0).max(PRODUCT_LIMITS.MAX_AUDIO_DURATION_SECONDS).optional(),
});

export const UploadCompleteRequestSchema = z.object({
  caption: z.string().trim().max(160).optional(),
  displayOrder: z.number().int().min(0).max(50).optional(),
  durationSeconds: z.number().int().min(0).max(PRODUCT_LIMITS.MAX_AUDIO_DURATION_SECONDS).optional(),
});

export const ReorderMediaRequestSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1),
        displayOrder: z.number().int().min(0).max(50),
        caption: z.string().trim().max(160).optional(),
      })
    )
    .max(20),
});

export const CreateInboxRequestSchema = z.object({
  displayName: z.string().trim().min(1, 'Your display name is required').max(80),
  promptMessage: z.string().trim().min(1).max(260).optional(),
  themeId: z.enum(THEME_IDS).default('classic-red'),
  allowAnonymous: z.boolean().default(true),
  unlockLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  unlockLocalTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  unlockAtUtc: z.string().datetime().optional(),
  timezone: z.string().trim().min(1).max(80).default('UTC'),
  turnstileToken: z.string().max(2048).optional(),
});

export const CreateContributionRequestSchema = z.object({
  senderName: z.string().trim().max(80).optional().default(''),
  isAnonymous: z.boolean().default(false),
  messageBody: z.string().trim().min(1, 'Please write a note').max(3000),
  paperStyle: z.enum(PAPER_STYLES).default('warm-cream'),
  stampId: z.enum(STAMP_IDS).default('evergreen-pine'),
  virtualGift: VirtualGiftSchema.optional(),
  photoFrameStyle: z.enum(PHOTO_FRAME_STYLE_IDS).optional().default('classic'),
  photoCaption: z.string().trim().max(120).optional().default(''),
  attachedSong: AttachedSongSchema.nullable().optional(),
  turnstileToken: z.string().max(2048).optional(),
});

export const AbuseReportRequestSchema = z.object({
  targetType: z.enum(['gift', 'inbox', 'contribution']),
  targetPublicId: z.string().trim().min(1).max(120),
  reason: z.enum(['harassment', 'spam', 'illegal_content', 'impersonation', 'privacy', 'other']),
  details: z.string().trim().max(1000).optional().default(''),
});

export interface SafeGiftMetadata {
  state: 'locked' | 'unlocked' | 'revoked' | 'expired' | 'draft';
  publicId: string;
  recipientName: string;
  senderName: string;
  deliveryStyle: DeliveryStyle;
  themeId: ThemeId;
  decoration: Pick<
    DecorationConfig,
    'ribbonColor' | 'waxSeal' | 'stampId' | 'ornamentId' | 'packageColor' | 'postmarkCity' | 'giftCardDesign'
  >;
  unlockAt: string;
  serverTime: string;
  timezone: string;
}

export interface GiftMediaItem {
  id: string;
  type: 'image' | 'audio';
  mimeType: string;
  byteSize: number;
  durationSeconds?: number | null;
  displayOrder: number;
  caption: string;
  url: string;
}

export interface UnlockedGiftContent {
  state: 'unlocked';
  publicId: string;
  recipientName: string;
  senderName: string;
  dedication: string;
  deliveryStyle: DeliveryStyle;
  themeId: ThemeId;
  unlockAt: string;
  serverTime: string;
  timezone: string;
  letter: {
    body: string;
    paperStyle: PaperStyle;
    letterFont: LetterFont;
    inkColor: InkColor;
    signature: string;
    letterDateLabel: string;
  };
  decoration: DecorationConfig;
  virtualGifts: VirtualGift[];
  media: GiftMediaItem[];
}

export interface OwnerGiftView {
  publicId: string;
  status: GiftStatus;
  recipientName: string;
  senderName: string;
  dedication: string;
  deliveryStyle: DeliveryStyle;
  themeId: ThemeId;
  decoration: DecorationConfig;
  letterContent: string;
  virtualGifts: VirtualGift[];
  unlockAt: string;
  timezone: string;
  serverTime: string;
  isUnlocked: boolean;
  openedCount: number;
  firstOpenedAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  expiresAt: string | null;
  media: GiftMediaItem[];
  auditEvents: Array<{ id: string; eventType: string; createdAt: string }>;
}

// =========================================================================
// 3D CHRISTMAS TREE ROOMS (Cloudflare D1 / Workers)
// =========================================================================
export const CreateRoomRequestSchema = z.object({
  title: z.string().trim().min(1, 'Room name is required').max(90),
  hostName: z.string().trim().min(1, 'Host name is required').max(80),
  theme: z.enum(ROOM_THEMES).default('bright-studio'),
  openImmediately: z.boolean().optional().default(true),
  unlockLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  unlockLocalTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  unlockAtUtc: z.string().datetime().optional(),
  timezone: z.string().trim().min(1).max(80).default('UTC'),
});

export const AddRoomGiftRequestSchema = z.object({
  recipientName: z.string().trim().min(1, 'To name is required').max(60),
  senderName: z.string().trim().min(1, 'From name is required').max(60),
  giftItemId: z.enum(GIFT_ITEM_IDS),
  giftReason: z.string().trim().max(280).optional().default(''),
  giftCardDesign: z.enum(GIFT_CARD_DESIGN_IDS).default('crimson-holly'),
  message: z.string().trim().max(1500).optional().default(''),
  boxColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#C8232C'),
  ribbonColor: z.enum(RIBBON_COLORS).default('antique-gold'),
  posX: z.number().min(-10).max(10),
  posZ: z.number().min(-10).max(10),
  rotationY: z.number().min(-Math.PI * 2).max(Math.PI * 2).default(0),
  photoFrameStyle: z.enum(PHOTO_FRAME_STYLE_IDS).optional().default('classic'),
  photoCaption: z.string().trim().max(120).optional().default(''),
  attachedSong: AttachedSongSchema.nullable().optional(),
});

export const UpdateRoomGiftPositionSchema = z.object({
  posX: z.number().min(-10).max(10),
  posZ: z.number().min(-10).max(10),
  rotationY: z.number().min(-Math.PI * 2).max(Math.PI * 2).optional(),
});

export interface RoomGiftItem {
  id: string;
  recipientName: string;
  senderName: string;
  giftCardDesign: GiftCardDesignId;
  boxColor: string;
  ribbonColor: RibbonColor;
  posX: number;
  posZ: number;
  rotationY: number;
  createdAt: string;
  // Revealed only when room unlock_at <= serverTime
  isUnlocked: boolean;
  giftItemId?: GiftItemId;
  giftReason?: string;
  message?: string;
  photoUrl?: string | null;
  photoFrameStyle?: PhotoFrameStyleId;
  photoCaption?: string;
  attachedSong?: AttachedSong | null;
  // Short-lived one-time upload token returned only on creation so sender can upload the box photo
  photoUploadToken?: string;
}

export interface RoomView {
  publicId: string;
  title: string;
  hostName: string;
  theme: RoomTheme;
  unlockAt: string;
  serverTime: string;
  timezone: string;
  isUnlocked: boolean;
  maxGifts: number;
  gifts: RoomGiftItem[];
}

