import {
  GIFT_CARD_DESIGN_MAP,
  GIFT_ITEM_MAP,
  type GiftCardDesignId,
  type GiftItemId,
} from '../../shared/giftCatalog';

interface ChristmasGiftCardPreviewProps {
  designId: GiftCardDesignId;
  toName: string;
  fromName: string;
  giftItemId?: GiftItemId;
  giftReason?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Renders any of the 6 selectable Christmas Gift Card variations with To:, From:,
 * and optional "Why I chose this gift". Letters live separately inside the gift box.
 */
export function ChristmasGiftCardPreview({
  designId,
  toName,
  fromName,
  giftItemId,
  giftReason,
  compact = false,
  className = '',
}: ChristmasGiftCardPreviewProps) {
  const design = GIFT_CARD_DESIGN_MAP[designId] ?? GIFT_CARD_DESIGN_MAP['crimson-holly'];
  const giftItem = giftItemId ? GIFT_ITEM_MAP[giftItemId] : null;

  return (
    <div
      className={`relative overflow-hidden rounded-xl border-2 shadow-sm transition-colors ${compact ? 'p-4' : 'p-6 sm:p-7'} ${className}`}
      style={{
        backgroundColor: design.bgHex,
        borderColor: design.borderHex,
        color: design.textHex,
      }}
    >
      {/* Candy stripe festive corner trim */}
      {design.id === 'candy-stripe' && (
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-2.5"
          style={{
            background:
              'repeating-linear-gradient(45deg, #D46170 0px, #D46170 10px, #FFFFFF 10px, #FFFFFF 16px, #6A9B83 16px, #6A9B83 26px, #FFFFFF 26px, #FFFFFF 32px)',
          }}
          aria-hidden="true"
        />
      )}

      {/* Subtle inner hairline frame */}
      <div
        className="pointer-events-none absolute inset-2.5 rounded-lg border opacity-35"
        style={{ borderColor: design.borderHex }}
        aria-hidden="true"
      />

      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2">
          <span
            className="font-mono-tabular text-[11px] font-semibold tracking-[0.14em]"
            style={{ color: design.accentHex }}
          >
            {design.badgeText}
          </span>
          {giftItem && (
            <span
              className="text-[11px] font-medium"
              style={{ color: design.mutedHex }}
            >
              {giftItem.name}
            </span>
          )}
        </div>

        <div className={`${compact ? 'mt-3 space-y-2' : 'mt-4 space-y-2.5'}`}>
          <div className="flex items-baseline gap-2 border-b pb-1.5" style={{ borderColor: `${design.borderHex}33` }}>
            <span className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: design.mutedHex }}>
              To:
            </span>
            <span className={`font-display font-semibold ${compact ? 'text-lg' : 'text-2xl'}`}>
              {toName || 'Someone Special'}
            </span>
          </div>

          <div className="flex items-baseline gap-2 border-b pb-1.5" style={{ borderColor: `${design.borderHex}33` }}>
            <span className="text-[11px] font-semibold tracking-wider uppercase" style={{ color: design.mutedHex }}>
              From:
            </span>
            <span className={`font-letter-serif italic ${compact ? 'text-base' : 'text-xl'}`}>
              {fromName || 'Your Name'}
            </span>
          </div>
        </div>

        {giftReason && (
          <div
            className={`mt-3.5 rounded-lg px-3.5 py-2.5 ${compact ? 'text-xs' : 'text-sm'}`}
            style={{
              backgroundColor: design.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(58,45,40,0.045)',
            }}
          >
            <div
              className="text-[10px] font-semibold tracking-wider uppercase"
              style={{ color: design.accentHex }}
            >
              Why I chose {giftItem ? `the ${giftItem.name}` : 'this gift'}
            </div>
            <p className="mt-1 font-letter-serif leading-relaxed italic" style={{ color: design.textHex }}>
              &ldquo;{giftReason}&rdquo;
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
