export const GIFT_ITEM_IDS = [
  'rose',
  'teddy-bear',
  'diamond-ring',
  'snow-globe',
  'hot-cocoa',
  'music-box',
  'knit-scarf',
  'cupcake',
  'camera',
  'star-lantern',
] as const;

export type GiftItemId = (typeof GIFT_ITEM_IDS)[number];

export interface GiftItemSpec {
  id: GiftItemId;
  name: string;
  tagline: string;
  exampleReason: string;
  accentHex: string;
}

export const GIFT_ITEMS_3D: GiftItemSpec[] = [
  {
    id: 'rose',
    name: 'Red Rose',
    tagline: 'Velvet bloom & emerald stem',
    exampleReason: 'Because I love you more every day',
    accentHex: '#C81E2B',
  },
  {
    id: 'teddy-bear',
    name: 'Teddy Bear',
    tagline: 'Plush bear with crimson bow',
    exampleReason: 'So you always have a warm hug nearby',
    accentHex: '#A06A42',
  },
  {
    id: 'diamond-ring',
    name: 'Ring Box',
    tagline: 'Velvet case & crystal ring',
    exampleReason: 'A little sparkle for someone priceless',
    accentHex: '#8B1E24',
  },
  {
    id: 'snow-globe',
    name: 'Snow Globe',
    tagline: 'Pine tree under winter glass',
    exampleReason: 'Reminded me of our favorite winter memory',
    accentHex: '#2B6CB0',
  },
  {
    id: 'hot-cocoa',
    name: 'Hot Cocoa',
    tagline: 'Ceramic mug & marshmallows',
    exampleReason: 'For cozy Christmas mornings together',
    accentHex: '#B83227',
  },
  {
    id: 'music-box',
    name: 'Music Box',
    tagline: 'Brass wind-up holiday melody',
    exampleReason: 'Play a little tune whenever you miss me',
    accentHex: '#B68B3E',
  },
  {
    id: 'knit-scarf',
    name: 'Winter Scarf',
    tagline: 'Folded crimson & cream knit',
    exampleReason: 'To keep you warm all winter long',
    accentHex: '#9E2A2B',
  },
  {
    id: 'cupcake',
    name: 'Holiday Cupcake',
    tagline: 'Frosted swirl & cherry topper',
    exampleReason: 'Because you make every day sweeter',
    accentHex: '#D9777F',
  },
  {
    id: 'camera',
    name: 'Instant Camera',
    tagline: 'Retro cream instant film camera',
    exampleReason: 'For all the memories we will make next year',
    accentHex: '#2D6A4F',
  },
  {
    id: 'star-lantern',
    name: 'Star Lantern',
    tagline: 'Golden parol with festive tassels',
    exampleReason: 'You brighten up my whole year',
    accentHex: '#D4A024',
  },
];

export const GIFT_ITEM_MAP: Record<GiftItemId, GiftItemSpec> = Object.fromEntries(
  GIFT_ITEMS_3D.map((item) => [item.id, item])
) as Record<GiftItemId, GiftItemSpec>;

export const GIFT_CARD_DESIGN_IDS = [
  'crimson-holly',
  'midnight-stars',
  'evergreen-gold',
  'kraft-post',
  'snowfall-cream',
  'candy-stripe',
] as const;

export type GiftCardDesignId = (typeof GIFT_CARD_DESIGN_IDS)[number];

export interface GiftCardDesignSpec {
  id: GiftCardDesignId;
  name: string;
  bgHex: string;
  borderHex: string;
  textHex: string;
  mutedHex: string;
  accentHex: string;
  badgeText: string;
  isDark: boolean;
}

export const GIFT_CARD_DESIGNS: GiftCardDesignSpec[] = [
  {
    id: 'crimson-holly',
    name: 'Classic Holly',
    bgHex: '#FFFDF8',
    borderHex: '#B91C26',
    textHex: '#1C1917',
    mutedHex: '#6B5E55',
    accentHex: '#B91C26',
    badgeText: 'MERRY CHRISTMAS',
    isDark: false,
  },
  {
    id: 'midnight-stars',
    name: 'Starry Night',
    bgHex: '#152036',
    borderHex: '#D4A84E',
    textHex: '#FAF7F0',
    mutedHex: '#B7C4DA',
    accentHex: '#E7C168',
    badgeText: 'SILENT NIGHT',
    isDark: true,
  },
  {
    id: 'evergreen-gold',
    name: 'Evergreen Gold',
    bgHex: '#183C2E',
    borderHex: '#D1A654',
    textHex: '#FAF7F0',
    mutedHex: '#BED3C8',
    accentHex: '#E5BD6B',
    badgeText: 'SEASON GREETINGS',
    isDark: true,
  },
  {
    id: 'kraft-post',
    name: 'North Post',
    bgHex: '#EFE2CE',
    borderHex: '#8B5E34',
    textHex: '#2B1F16',
    mutedHex: '#6E553E',
    accentHex: '#9E2A2B',
    badgeText: 'NORTH POLE EXPRESS',
    isDark: false,
  },
  {
    id: 'snowfall-cream',
    name: 'Winter Snow',
    bgHex: '#F3F8FC',
    borderHex: '#4A7C9B',
    textHex: '#172838',
    mutedHex: '#52708A',
    accentHex: '#2F6690',
    badgeText: 'WINTER WISHES',
    isDark: false,
  },
  {
    id: 'candy-stripe',
    name: 'Candy Stripe',
    bgHex: '#FFF8F6',
    borderHex: '#C81E2B',
    textHex: '#231817',
    mutedHex: '#7A5451',
    accentHex: '#1E6B45',
    badgeText: 'HAPPY HOLIDAYS',
    isDark: false,
  },
];

export const GIFT_CARD_DESIGN_MAP: Record<GiftCardDesignId, GiftCardDesignSpec> = Object.fromEntries(
  GIFT_CARD_DESIGNS.map((d) => [d.id, d])
) as Record<GiftCardDesignId, GiftCardDesignSpec>;

export const BOX_WRAP_PRESETS = [
  { id: 'crimson', name: 'Festive Red', boxHex: '#DC2F40', ribbon: 'antique-gold' as const },
  { id: 'evergreen', name: 'Emerald Pine', boxHex: '#1D8A4E', ribbon: 'ivory' as const },
  { id: 'cream', name: 'Snow Cream', boxHex: '#F8F0E3', ribbon: 'crimson' as const },
  { id: 'navy', name: 'Royal Blue', boxHex: '#2B52B8', ribbon: 'antique-gold' as const },
  { id: 'blush', name: 'Berry Coral', boxHex: '#F0546E', ribbon: 'ivory' as const },
  { id: 'kraft', name: 'Gingerbread', boxHex: '#CC843F', ribbon: 'forest' as const },
] as const;

export const PHOTO_FRAME_STYLE_IDS = [
  'classic',
  'starry-night',
  'pasko-gold',
  'holly',
] as const;

export type PhotoFrameStyleId = (typeof PHOTO_FRAME_STYLE_IDS)[number];

export interface PhotoFrameStyleSpec {
  id: PhotoFrameStyleId;
  name: string;
  tagline: string;
  frameBgHex: string;
  trimHex: string;
  textHex: string;
  accentHex: string;
  isDark: boolean;
}

export const PHOTO_FRAME_STYLES: PhotoFrameStyleSpec[] = [
  {
    id: 'classic',
    name: 'Classic Polaroid',
    tagline: 'Warm archival cream instant film border',
    frameBgHex: '#FDFBF7',
    trimHex: '#E5DDD1',
    textHex: '#3A2D28',
    accentHex: '#C49A4A',
    isDark: false,
  },
  {
    id: 'starry-night',
    name: 'Starry Night',
    tagline: 'Midnight navy velvet with golden corner stars',
    frameBgHex: '#13203B',
    trimHex: '#E8C15A',
    textHex: '#FDF8EC',
    accentHex: '#F5D376',
    isDark: true,
  },
  {
    id: 'pasko-gold',
    name: 'Pasko Gold',
    tagline: 'Capiz cream framed with Filipino gold parol filigree',
    frameBgHex: '#FFF9EC',
    trimHex: '#D49E32',
    textHex: '#593D16',
    accentHex: '#E6A82E',
    isDark: false,
  },
  {
    id: 'holly',
    name: 'Holly',
    tagline: 'Festive crimson frame with evergreen holly accents',
    frameBgHex: '#C8283B',
    trimHex: '#FFF6EB',
    textHex: '#FFFDF8',
    accentHex: '#289957',
    isDark: true,
  },
];

export const PHOTO_FRAME_STYLE_MAP: Record<PhotoFrameStyleId, PhotoFrameStyleSpec> = Object.fromEntries(
  PHOTO_FRAME_STYLES.map((f) => [f.id, f])
) as Record<PhotoFrameStyleId, PhotoFrameStyleSpec>;

export const ROOM_THEMES = ['bright-studio', 'cozy-cabin', 'twilight-pine'] as const;
export type RoomTheme = (typeof ROOM_THEMES)[number];

export const ROOM_FLOOR_BOUNDS = {
  MIN_RADIUS: 2.35, // Keeps boxes clear of the giant Christmas tree skirt & lower boughs
  MAX_RADIUS: 6.4, // Generous cozy rug floor around the giant tree
  MIN_BOX_SPACING: 1.0,
} as const;

/**
 * Clamps any (x, z) floor coordinate so a gift box always sits cleanly on the room floor
 * outside the central Christmas tree trunk and inside the room perimeter.
 */
export function clampRoomGiftPosition(x: number, z: number): { x: number; z: number } {
  const safeX = Number.isFinite(x) ? x : 2.9;
  const safeZ = Number.isFinite(z) ? z : 1.7;
  let dist = Math.hypot(safeX, safeZ);

  if (dist < 0.0001) {
    return { x: ROOM_FLOOR_BOUNDS.MIN_RADIUS + 0.5, z: 0 };
  }

  let nx = safeX;
  let nz = safeZ;
  if (dist < ROOM_FLOOR_BOUNDS.MIN_RADIUS) {
    const scale = ROOM_FLOOR_BOUNDS.MIN_RADIUS / dist;
    nx *= scale;
    nz *= scale;
  } else if (dist > ROOM_FLOOR_BOUNDS.MAX_RADIUS) {
    const scale = ROOM_FLOOR_BOUNDS.MAX_RADIUS / dist;
    nx *= scale;
    nz *= scale;
  }

  return {
    x: Math.round(nx * 100) / 100,
    z: Math.round(nz * 100) / 100,
  };
}

/**
 * Finds a clean, non-overlapping default placement spot around the Christmas tree
 * when a user starts placing a new gift box.
 */
export function findOpenRoomSlot(existing: Array<{ posX: number; posZ: number }>): {
  x: number;
  z: number;
  rotationY: number;
} {
  const rings = [2.95, 4.15, 5.35];
  for (const r of rings) {
    const steps = Math.round(r * 5);
    for (let i = 0; i < steps; i++) {
      // Start near the front-right of the tree so the user immediately sees their box
      const angle = 0.55 + (i / steps) * Math.PI * 2;
      const candX = Math.cos(angle) * r;
      const candZ = Math.sin(angle) * r;
      const overlaps = existing.some(
        (b) => Math.hypot(b.posX - candX, b.posZ - candZ) < ROOM_FLOOR_BOUNDS.MIN_BOX_SPACING
      );
      if (!overlaps) {
        return {
          x: Math.round(candX * 100) / 100,
          z: Math.round(candZ * 100) / 100,
          rotationY: Math.round((-angle + Math.PI / 2) * 100) / 100,
        };
      }
    }
  }
  return { x: 2.6, z: 2.2, rotationY: 0.35 };
}
