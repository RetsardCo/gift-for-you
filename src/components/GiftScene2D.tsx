import type { DecorationConfig, DeliveryStyle } from '../../shared/types';

export interface GiftSceneProps {
  deliveryStyle: DeliveryStyle;
  recipientName: string;
  senderName: string;
  decoration: Pick<
    DecorationConfig,
    'ribbonColor' | 'waxSeal' | 'stampId' | 'ornamentId' | 'packageColor' | 'postmarkCity'
  >;
  /** 0 = sealed closed, 1 = fully opened */
  openProgress: number;
  interactive?: boolean;
  onSealClick?: () => void;
  roomMood?: 'desk' | 'gift-room';
}

const RIBBON_HEX: Record<string, string> = {
  crimson: '#8B1E24',
  forest: '#1E4635',
  'antique-gold': '#B3873B',
  ivory: '#EDE6D8',
  midnight: '#1D2B42',
};

const SEAL_LABEL: Record<string, string> = {
  'pine-sprig': 'Pine',
  'north-star': 'Star',
  'post-horn': 'Post',
  snowflake: 'Snow',
  monogram: 'CPO',
};

const STAMP_ACCENT: Record<string, { bg: string; label: string }> = {
  'evergreen-pine': { bg: '#1E4635', label: 'PINE POST' },
  'winter-star': { bg: '#1D2B42', label: 'NORTH STAR' },
  'snowy-cabin': { bg: '#7A2E28', label: 'WINTER CABIN' },
  'north-post': { bg: '#8B5E34', label: 'NORTH MAIL' },
};

/**
 * Tactile 2D handcrafted SVG/CSS renderer for Classic Envelope, Wrapped Parcel, and Gift Box.
 * Serves as an instant-loading, accessible, zero-WebGL fallback and reduced-motion renderer.
 */
export function GiftScene2D({
  deliveryStyle,
  recipientName,
  senderName,
  decoration,
  openProgress,
  interactive = false,
  onSealClick,
  roomMood = 'desk',
}: GiftSceneProps) {
  const pkgHex = decoration.packageColor || '#8B1E24';
  const ribbonHex = RIBBON_HEX[decoration.ribbonColor] || '#B3873B';
  const stamp = STAMP_ACCENT[decoration.stampId] || STAMP_ACCENT['evergreen-pine'];
  const isLightPaper = pkgHex.toUpperCase() === '#EFE8DC' || pkgHex.toUpperCase() === '#FAF7F2';
  const clamped = Math.max(0, Math.min(1, openProgress));
  const lidOffset = clamped * 68;
  const letterRise = Math.max(0, (clamped - 0.25) / 0.75) * 72;
  const sealOpacity = Math.max(0, 1 - clamped * 2.5);

  const WrapperTag = interactive && onSealClick ? 'button' : 'div';

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden rounded-xl p-6 select-none ${
        roomMood === 'gift-room'
          ? 'bg-gradient-to-b from-[#17221D] via-[#1B2822] to-[#111915] text-[#FAF7F2]'
          : 'bg-gradient-to-b from-[#F4EFE6] to-[#EAE1D2] text-[#1C1917]'
      }`}
      data-testid="gift-scene-2d"
      data-delivery-style={deliveryStyle}
      data-open-progress={clamped.toFixed(2)}
    >
      {/* Subtle table grounding shadow */}
      <div
        className="pointer-events-none absolute bottom-10 h-10 w-72 rounded-full blur-xl"
        style={{
          background:
            roomMood === 'gift-room'
              ? 'radial-gradient(circle, rgba(0,0,0,0.65) 0%, transparent 72%)'
              : 'radial-gradient(circle, rgba(28,25,23,0.22) 0%, transparent 72%)',
        }}
      />

      <WrapperTag
        type={interactive && onSealClick ? 'button' : undefined}
        onClick={interactive ? onSealClick : undefined}
        aria-label={
          interactive && onSealClick
            ? `Open ${deliveryStyle.replace('_', ' ')} addressed to ${recipientName || 'recipient'}`
            : undefined
        }
        className={`relative flex flex-col items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8B1E24] ${
          interactive && onSealClick ? 'cursor-pointer transition-transform duration-200 hover:scale-[1.02]' : ''
        }`}
      >
        <svg
          viewBox="0 0 420 320"
          className="h-auto w-full max-w-[380px] drop-shadow-xl"
          role="img"
          aria-label={`${deliveryStyle.replace('_', ' ')} prepared for ${recipientName || 'Recipient'} from ${senderName || 'Sender'}`}
        >
          <defs>
            <linearGradient id="paperSheen" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.08" />
            </linearGradient>
            <radialGradient id="waxGlow" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#B8323B" />
              <stop offset="70%" stopColor="#8B1E24" />
              <stop offset="100%" stopColor="#5C1116" />
            </radialGradient>
          </defs>

          {/* Emerging folded letter sheet when opening */}
          <g
            style={{
              transform: `translateY(${-letterRise}px)`,
              opacity: clamped > 0.15 ? 1 : 0,
              transition: 'transform 300ms ease-out, opacity 250ms ease-out',
            }}
          >
            <rect
              x="105"
              y="108"
              width="210"
              height="135"
              rx="4"
              fill="#FBF7EF"
              stroke="rgba(28,25,23,0.18)"
              strokeWidth="1.5"
            />
            <line x1="130" y1="142" x2="290" y2="142" stroke="#D5CBB8" strokeWidth="2" />
            <line x1="130" y1="164" x2="265" y2="164" stroke="#D5CBB8" strokeWidth="2" />
            <line x1="130" y1="186" x2="278" y2="186" stroke="#D5CBB8" strokeWidth="2" />
            <text x="130" y="128" fill="#8B1E24" fontSize="11" fontFamily="Georgia, serif">
              Dear {(recipientName || 'Friend').slice(0, 22)},
            </text>
          </g>

          {deliveryStyle === 'envelope' && (
            <g>
              {/* Envelope body */}
              <rect
                x="50"
                y="95"
                width="320"
                height="190"
                rx="6"
                fill={pkgHex}
                stroke={isLightPaper ? 'rgba(28,25,23,0.2)' : 'rgba(255,255,255,0.15)'}
                strokeWidth="1.5"
              />
              <rect x="50" y="95" width="320" height="190" rx="6" fill="url(#paperSheen)" />

              {/* Bottom envelope fold lines */}
              <path
                d="M52 283 L210 176 L368 283"
                fill="none"
                stroke={isLightPaper ? 'rgba(28,25,23,0.12)' : 'rgba(255,255,255,0.16)'}
                strokeWidth="1.5"
              />

              {/* Postage stamp top-right */}
              <g transform="translate(300, 112)">
                <rect
                  x="0"
                  y="0"
                  width="50"
                  height="60"
                  rx="2"
                  fill="#FAF7F2"
                  stroke="rgba(28,25,23,0.35)"
                  strokeDasharray="3 2"
                  strokeWidth="1.4"
                />
                <rect x="5" y="5" width="40" height="50" fill={stamp.bg} />
                <text
                  x="25"
                  y="32"
                  textAnchor="middle"
                  fill="#FAF7F2"
                  fontSize="7"
                  fontWeight="600"
                  fontFamily="monospace"
                >
                  DEC 25
                </text>
                <text
                  x="25"
                  y="45"
                  textAnchor="middle"
                  fill="#E8D8B0"
                  fontSize="5.5"
                  fontFamily="monospace"
                >
                  {stamp.label}
                </text>
              </g>

              {/* Postmark ring */}
              <g transform="translate(262, 134)" opacity="0.5">
                <circle
                  cx="0"
                  cy="0"
                  r="20"
                  fill="none"
                  stroke={isLightPaper ? '#1C1917' : '#FAF7F2'}
                  strokeWidth="1.2"
                />
                <text
                  x="0"
                  y="3"
                  textAnchor="middle"
                  fill={isLightPaper ? '#1C1917' : '#FAF7F2'}
                  fontSize="6"
                  fontFamily="monospace"
                >
                  25 DEC
                </text>
              </g>

              {/* Address Label */}
              <g transform="translate(76, 188)">
                <rect
                  x="0"
                  y="0"
                  width="190"
                  height="72"
                  rx="3"
                  fill="#FAF7F2"
                  stroke="rgba(28,25,23,0.18)"
                  strokeWidth="1"
                />
                <text x="12" y="20" fill="#78716C" fontSize="8" fontFamily="monospace">
                  DELIVER TO
                </text>
                <text x="12" y="42" fill="#1C1917" fontSize="15" fontFamily="Georgia, serif" fontWeight="600">
                  {(recipientName || 'Recipient Name').slice(0, 20)}
                </text>
                <text x="12" y="60" fill="#57534E" fontSize="10" fontFamily="sans-serif">
                  From {(senderName || 'Sender').slice(0, 22)}
                </text>
              </g>

              {/* Hinged top flap */}
              <path
                d={
                  clamped > 0.35
                    ? 'M50 96 L210 26 L370 96 Z'
                    : 'M50 96 L210 198 L370 96 Z'
                }
                fill={pkgHex}
                stroke={isLightPaper ? 'rgba(28,25,23,0.18)' : 'rgba(255,255,255,0.22)'}
                strokeWidth="1.5"
              />
            </g>
          )}

          {deliveryStyle === 'parcel' && (
            <g>
              {/* Parcel box body */}
              <rect
                x="68"
                y="92"
                width="284"
                height="196"
                rx="8"
                fill={pkgHex}
                stroke="rgba(28,25,23,0.22)"
                strokeWidth="1.5"
              />
              <rect x="68" y="92" width="284" height="196" rx="8" fill="url(#paperSheen)" />

              {/* Cross satin ribbons */}
              <g
                style={{
                  transform: `translateY(${-lidOffset * 0.5}px)`,
                  opacity: Math.max(0.15, 1 - clamped * 0.85),
                }}
              >
                <rect x="195" y="92" width="30" height="196" fill={ribbonHex} />
                <rect x="68" y="176" width="284" height="28" fill={ribbonHex} />
                {/* Bow loops */}
                <ellipse cx="188" cy="186" rx="26" ry="13" transform="rotate(-18 188 186)" fill={ribbonHex} stroke="rgba(255,255,255,0.28)" />
                <ellipse cx="232" cy="186" rx="26" ry="13" transform="rotate(18 232 186)" fill={ribbonHex} stroke="rgba(255,255,255,0.28)" />
                <circle cx="210" cy="190" r="10" fill={ribbonHex} stroke="rgba(255,255,255,0.35)" />
              </g>

              {/* Address tag */}
              <g transform="translate(88, 114)">
                <rect x="0" y="0" width="94" height="50" rx="3" fill="#FAF7F2" stroke="rgba(28,25,23,0.2)" />
                <text x="9" y="16" fill="#78716C" fontSize="7" fontFamily="monospace">
                  PARCEL FOR
                </text>
                <text x="9" y="32" fill="#1C1917" fontSize="11" fontFamily="Georgia, serif" fontWeight="600">
                  {(recipientName || 'Recipient').slice(0, 13)}
                </text>
                <text x="9" y="44" fill="#57534E" fontSize="8" fontFamily="sans-serif">
                  {(senderName || 'Sender').slice(0, 14)}
                </text>
              </g>

              {/* Corner postage stamp */}
              <g transform="translate(290, 112)">
                <rect x="0" y="0" width="44" height="52" rx="2" fill="#FAF7F2" stroke="rgba(28,25,23,0.35)" strokeDasharray="3 2" />
                <rect x="4" y="4" width="36" height="44" fill={stamp.bg} />
                <text x="22" y="30" textAnchor="middle" fill="#FAF7F2" fontSize="6.5" fontFamily="monospace">
                  25 DEC
                </text>
              </g>
            </g>
          )}

          {deliveryStyle === 'gift_box' && (
            <g>
              {/* Rigid base box */}
              <rect
                x="78"
                y="136"
                width="264"
                height="152"
                rx="6"
                fill={pkgHex}
                stroke="rgba(28,25,23,0.2)"
                strokeWidth="1.5"
              />
              <rect x="78" y="136" width="264" height="152" rx="6" fill="url(#paperSheen)" />
              <rect x="196" y="136" width="28" height="152" fill={ribbonHex} />

              {/* Address plaque on base */}
              <g transform="translate(102, 222)">
                <rect x="0" y="0" width="216" height="48" rx="3" fill="#FAF7F2" stroke="rgba(28,25,23,0.18)" />
                <text x="108" y="21" textAnchor="middle" fill="#1C1917" fontSize="13" fontFamily="Georgia, serif" fontWeight="600">
                  For {(recipientName || 'Recipient').slice(0, 22)}
                </text>
                <text x="108" y="37" textAnchor="middle" fill="#57534E" fontSize="9.5" fontFamily="sans-serif">
                  From {(senderName || 'Sender').slice(0, 24)}
                </text>
              </g>

              {/* Overhanging beveled lid that lifts upward on open */}
              <g
                style={{
                  transform: `translateY(${-lidOffset}px) rotate(${clamped * -6}deg)`,
                  transformOrigin: '210px 115px',
                  transition: 'transform 350ms cubic-bezier(0.16,1,0.3,1)',
                }}
              >
                <rect
                  x="68"
                  y="96"
                  width="284"
                  height="46"
                  rx="5"
                  fill={pkgHex}
                  stroke="rgba(255,255,255,0.24)"
                  strokeWidth="1.5"
                />
                <rect x="196" y="96" width="28" height="46" fill={ribbonHex} />
                {/* Sculpted bow on top of lid */}
                <path
                  d="M210 96 C182 54, 146 72, 184 96 Z"
                  fill={ribbonHex}
                  stroke="rgba(255,255,255,0.28)"
                />
                <path
                  d="M210 96 C238 54, 274 72, 236 96 Z"
                  fill={ribbonHex}
                  stroke="rgba(255,255,255,0.28)"
                />
                <circle cx="210" cy="94" r="9" fill={ribbonHex} stroke="rgba(255,255,255,0.35)" />
              </g>
            </g>
          )}

          {/* Wax seal medallion (fades/cracks on opening) */}
          {sealOpacity > 0.02 && (
            <g
              transform={
                deliveryStyle === 'envelope'
                  ? 'translate(210, 192)'
                  : deliveryStyle === 'parcel'
                    ? 'translate(210, 190)'
                    : 'translate(210, 142)'
              }
              opacity={sealOpacity}
            >
              <circle cx="0" cy="0" r="24" fill="url(#waxGlow)" stroke="#5C1116" strokeWidth="1.5" />
              <circle cx="0" cy="0" r="18" fill="none" stroke="rgba(232,216,176,0.65)" strokeWidth="1.2" />
              <text
                x="0"
                y="4"
                textAnchor="middle"
                fill="#F5E6C8"
                fontSize="8.5"
                fontWeight="600"
                fontFamily="Georgia, serif"
              >
                {SEAL_LABEL[decoration.waxSeal] || 'SEAL'}
              </text>
            </g>
          )}

          {/* Optional holiday ornament sprig */}
          {decoration.ornamentId !== 'none' && (
            <g transform="translate(88, 102)" opacity={Math.max(0.2, 1 - clamped * 0.7)}>
              {decoration.ornamentId === 'pine-sprig' && (
                <path
                  d="M0 16 Q16 0 36 8 M10 10 L14 0 M18 8 L24 0 M26 8 L34 2"
                  stroke="#2C684D"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                />
              )}
              {decoration.ornamentId === 'brass-bell' && (
                <g>
                  <circle cx="14" cy="14" r="10" fill="#C49A4A" stroke="#7A5A1E" strokeWidth="1.4" />
                  <circle cx="11" cy="11" r="2.5" fill="#F6E5B8" />
                </g>
              )}
              {decoration.ornamentId === 'star-charm' && (
                <polygon
                  points="14,2 17,10 26,10 19,15 21,24 14,19 7,24 9,15 2,10 11,10"
                  fill="#D4A94E"
                  stroke="#7A5A1E"
                  strokeWidth="1"
                />
              )}
              {decoration.ornamentId === 'dried-orange' && (
                <g>
                  <circle cx="14" cy="14" r="12" fill="#C96B2C" stroke="#7F3C14" strokeWidth="1.5" />
                  <circle cx="14" cy="14" r="9" fill="#E38E49" />
                </g>
              )}
            </g>
          )}
        </svg>
      </WrapperTag>
    </div>
  );
}
