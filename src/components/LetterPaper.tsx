import type { InkColor, LetterFont, PaperStyle } from '../../shared/types';

interface LetterPaperProps {
  recipientName: string;
  senderName: string;
  dedication?: string;
  body: string;
  paperStyle: PaperStyle;
  letterFont: LetterFont;
  inkColor: InkColor;
  signature: string;
  letterDateLabel: string;
  postmarkCity?: string;
}

const PAPER_CLASS: Record<PaperStyle, string> = {
  'warm-cream': 'paper-warm-cream border-[#1C1917]/12',
  'linen-ivory': 'paper-linen-ivory border-[#1C1917]/12',
  'winter-parchment': 'paper-winter-parchment border-[#8B6C42]/22',
  'pine-frost': 'paper-pine-frost border-[#1E4635]/18',
  'midnight-velvet': 'paper-midnight-velvet border-white/15',
};

const FONT_CLASS: Record<LetterFont, string> = {
  serif: 'font-letter-serif',
  sans: 'font-sans',
  editorial: 'font-display',
};

const INK_CLASS: Record<InkColor, string> = {
  charcoal: 'text-[#1C1917]',
  walnut: 'text-[#3F2B1D]',
  pine: 'text-[#163628]',
  crimson: 'text-[#6E171C]',
  ivory: 'text-[#F5EFE4]',
};

/**
 * Renders a user-authored Christmas letter on archival stationery.
 * Strictly renders plain text via React text nodes (zero HTML injection).
 */
export function LetterPaper({
  recipientName,
  senderName,
  dedication,
  body,
  paperStyle,
  letterFont,
  inkColor,
  signature,
  letterDateLabel,
  postmarkCity = 'North Post Bureau',
}: LetterPaperProps) {
  const isDarkPaper = paperStyle === 'midnight-velvet';
  const effectiveInk = isDarkPaper ? 'text-[#F5EFE4]' : INK_CLASS[inkColor] || 'text-[#1C1917]';
  const mutedInk = isDarkPaper ? 'text-[#C8C0B4]' : 'text-[#78716C]';
  const dividerColor = isDarkPaper ? 'border-white/15' : 'border-[#1C1917]/12';

  const paragraphs = body
    .replace(/\r\n/g, '\n')
    .split('\n\n')
    .filter((p) => p.length > 0);

  return (
    <article
      className={`relative mx-auto w-full max-w-[720px] rounded-xl border p-7 shadow-sm sm:p-11 ${PAPER_CLASS[paperStyle]}`}
      aria-label={`Letter for ${recipientName}`}
    >
      {/* Subtle stationery top header & postmark */}
      <div className={`flex flex-wrap items-baseline justify-between gap-3 border-b pb-4 ${dividerColor}`}>
        <div className={`font-mono-tabular text-xs tracking-wide ${mutedInk}`}>
          {postmarkCity} · {letterDateLabel || 'December 25'}
        </div>
        <div className={`text-xs ${mutedInk}`}>For {recipientName || 'Recipient'}</div>
      </div>

      {dedication && (
        <p className={`mt-5 text-sm italic ${mutedInk}`}>{dedication}</p>
      )}

      {/* Letter body rendered strictly as safe React text */}
      <div className={`mt-6 space-y-4 text-base leading-[1.78] sm:text-[17px] ${FONT_CLASS[letterFont]} ${effectiveInk}`}>
        {paragraphs.length > 0 ? (
          paragraphs.map((para, idx) => (
            <p key={idx} className="whitespace-pre-wrap break-words">
              {para}
            </p>
          ))
        ) : (
          <p className={`italic ${mutedInk}`}>Your handwritten letter will appear here...</p>
        )}
      </div>

      {/* Signature block — Caveat script strictly for the short closing signature */}
      <div className={`mt-9 flex flex-col items-end border-t pt-6 ${dividerColor}`}>
        <span className={`font-signature text-3xl leading-none ${effectiveInk}`}>
          {signature || senderName || 'With warmth'}
        </span>
        <span className={`mt-2 text-xs ${mutedInk}`}>
          Dispatched by {senderName || 'Sender'}
        </span>
      </div>
    </article>
  );
}
