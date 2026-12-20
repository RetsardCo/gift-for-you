import { useState } from 'react';
import { ArrowRight, Lock, Mail, Package, ShieldCheck } from 'lucide-react';
import { DEFAULT_DECORATION, THEME_CATALOG, type DeliveryStyle, type ThemeId } from '../../shared/types';
import { GiftViewport } from '../components/GiftViewport';
import { SiteLayout } from '../components/SiteLayout';
import { Link, useRouter } from '../utils/router';

const HERO_IMAGE = '/src/assets/images/hero_christmas_post_1797736742427.jpg';
const CRAFT_IMAGE = '/src/assets/images/postal_stamps_craft_1797736743841.jpg';

function extractPublicId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/gift\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  if (/^[a-zA-Z0-9_-]{6,64}$/.test(trimmed)) return trimmed;
  return null;
}

export function LandingPage() {
  const { navigate } = useRouter();
  const [showcaseStyle, setShowcaseStyle] = useState<DeliveryStyle>('envelope');
  const [showcaseTheme, setShowcaseTheme] = useState<ThemeId>('classic-red');
  const [showcaseOpen, setShowcaseOpen] = useState(0);
  const [giftCodeInput, setGiftCodeInput] = useState('');
  const [lookupError, setLookupError] = useState('');

  const theme = THEME_CATALOG[showcaseTheme];

  const handleOpenExisting = (e: React.FormEvent) => {
    e.preventDefault();
    const id = extractPublicId(giftCodeInput);
    if (!id) {
      setLookupError('Paste a full delivery link or enter the delivery code from your invitation.');
      return;
    }
    setLookupError('');
    navigate(`/gift/${encodeURIComponent(id)}`);
  };

  return (
    <SiteLayout>
      {/* Hero Section — Balanced 2-Column Editorial Split */}
      <section className="mx-auto max-w-[1200px] px-5 pt-10 pb-16 sm:px-8 lg:pt-14 lg:pb-24">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-medium tracking-wide text-[#8B1E24]">
              Private holiday correspondence · Server-enforced time lock
            </p>
            <h1 className="mt-4 font-display text-[clamp(2.35rem,4.2vw,3.65rem)] leading-[1.08] font-semibold tracking-tight text-[#1C1917]">
              A little something, waiting just for you.
            </h1>
            <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-[#57534E] sm:text-lg">
              Write a letter, wrap it as a Christmas delivery, and let someone special open it on
              December 25. Keep photographs, a voice note, and personal promises sealed until the
              exact morning you choose.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/create"
                className="inline-flex items-center gap-2 rounded-lg bg-[#8B1E24] px-6 py-3.5 text-sm font-semibold text-[#FAF7F2] transition-colors hover:bg-[#70161B] whitespace-nowrap"
              >
                Create your Christmas delivery
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/gift/demo-christmas-ready"
                className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-[#1C1917] underline decoration-[#1C1917]/30 underline-offset-4 transition-colors hover:decoration-[#8B1E24] hover:text-[#8B1E24] whitespace-nowrap"
              >
                Open sample delivery
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#78716C]">
              <span>No account required</span>
              <span aria-hidden="true">·</span>
              <span>Separate private owner link</span>
              <span aria-hidden="true">·</span>
              <span>Works in 3D &amp; 2D on any phone</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-[#1C1917]/10 bg-[#EFE8DC]">
              <img
                src={HERO_IMAGE}
                alt="Handcrafted cream cotton Christmas envelope sealed with deep crimson wax beside a kraft holiday parcel and fountain pen on a walnut desk"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* How It Works — Create -> Wrap -> Deliver (Editorial Asymmetric Composition) */}
      <section
        id="how-it-works"
        className="border-t border-[#1C1917]/10 bg-[#F3EDE3]/65 py-16 sm:py-22"
      >
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-medium text-[#8B1E24]">How it works</p>
              <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
                Prepared at the post desk, opened on Christmas morning.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#57534E]">
                No registration walls or public feeds. You prepare a quiet, personal dispatch for a
                partner, parent, sibling, friend, or colleague — and our server holds the contents
                until the clock strikes your scheduled time.
              </p>
              <div className="mt-7 overflow-hidden rounded-xl border border-[#1C1917]/10 bg-[#FAF7F2]">
                <img
                  src={CRAFT_IMAGE}
                  alt="Vintage Christmas postage stamps, brass wax seal stamp, ivory stationery paper, and muted gold ribbon on linen cloth"
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>

            <div className="space-y-8 lg:col-span-7 lg:pl-6">
              <div className="border-b border-[#1C1917]/10 pb-8">
                <h3 className="font-display text-xl font-semibold text-[#1C1917]">
                  01. Write &amp; enclose your memories
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                  Compose a full letter on archival cream, linen, or midnight stationery. Attach up
                  to 5 photographs with personal captions, record a short voice message right from
                  your browser, and tuck in thoughtful coupons or promises.
                </p>
              </div>

              <div className="border-b border-[#1C1917]/10 pb-8">
                <h3 className="font-display text-xl font-semibold text-[#1C1917]">
                  02. Wrap, stamp &amp; seal the package
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                  Choose a Classic Envelope, Wrapped Parcel, or two-piece Gift Box. Pick your paper
                  palette, satin ribbon, wax seal crest, holiday postage stamp, and sprig ornament —
                  updating live in our interactive 3D and 2D preview.
                </p>
              </div>

              <div>
                <h3 className="font-display text-xl font-semibold text-[#1C1917]">
                  03. Schedule &amp; share with confidence
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#57534E]">
                  Set December 25 at 9:00 AM in your recipient&apos;s timezone (or any date you
                  choose). Share their unique link or QR card now; keep your separate private owner
                  link safe so you can edit, revoke, or delete the delivery at any time.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Package Showcase */}
      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 sm:py-22">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-[#1C1917]/10 bg-[#EFE8DC]">
              <GiftViewport
                deliveryStyle={showcaseStyle}
                recipientName="Clara Vance"
                senderName="Arthur Vance"
                decoration={{
                  ...DEFAULT_DECORATION,
                  packageColor: theme.packageHex,
                  ribbonColor: theme.ribbon,
                }}
                openProgress={showcaseOpen}
                interactive
                onSealClick={() => setShowcaseOpen((v) => (v > 0.5 ? 0 : 1))}
                roomMood="gift-room"
                className="h-[340px] sm:h-[420px]"
              />
            </div>
          </div>

          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-[#1E4635]">Interactive Gift Room</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#1C1917]">
              Tactile unwrapping, readable everywhere.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#57534E]">
              Try switching parcel styles, paper palettes, or tapping the seal to preview how your
              recipient unwraps their delivery. Every scene includes a crisp 2D fallback and a
              reduced-motion option so the letter is always effortless to read.
            </p>

            {/* Style selector */}
            <div className="mt-6">
              <p className="text-xs font-medium text-[#57534E]">Delivery style</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'envelope', label: 'Envelope', icon: Mail },
                    { id: 'parcel', label: 'Parcel', icon: Package },
                    { id: 'gift_box', label: 'Gift Box', icon: Package },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setShowcaseStyle(item.id)}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      showcaseStyle === item.id
                        ? 'border-[#8B1E24] bg-[#8B1E24] text-[#FAF7F2]'
                        : 'border-[#1C1917]/15 bg-[#FFFFFF] text-[#1C1917] hover:bg-[#F3EDE3]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme selector */}
            <div className="mt-5">
              <p className="text-xs font-medium text-[#57534E]">Stationery finish</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {(Object.keys(THEME_CATALOG) as ThemeId[]).map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setShowcaseTheme(tid)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      showcaseTheme === tid
                        ? 'border-[#1C1917] bg-[#1C1917] text-[#FAF7F2]'
                        : 'border-[#1C1917]/15 bg-[#FFFFFF] text-[#1C1917] hover:bg-[#F3EDE3]'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15"
                      style={{ backgroundColor: THEME_CATALOG[tid].packageHex }}
                    />
                    {THEME_CATALOG[tid].name}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setShowcaseOpen((v) => (v > 0.5 ? 0 : 1))}
                className="rounded-lg border border-[#1C1917]/20 bg-[#FFFFFF] px-4 py-2.5 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EDE3] whitespace-nowrap"
              >
                {showcaseOpen > 0.5 ? 'Reseal preview' : 'Preview opening'}
              </button>
              <Link
                to="/gift/demo-christmas-sealed"
                className="text-sm font-medium text-[#8B1E24] underline-offset-4 hover:underline"
              >
                View sealed Dec 25 demo
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Open an Existing Gift + Server Time-Lock & Privacy Explanation */}
      <section
        id="open-gift"
        className="border-t border-[#1C1917]/10 bg-[#FFFFFF] py-16 sm:py-20"
      >
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-[#8B1E24]">Received a delivery?</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-[#1C1917] sm:text-3xl">
              Open a Christmas delivery
            </h2>
            <p className="mt-2 text-sm text-[#57534E]">
              Paste your recipient link or delivery code below to check its countdown or break the
              wax seal.
            </p>
            <form onSubmit={handleOpenExisting} className="mt-5 flex flex-col gap-3 sm:flex-row">
              <label htmlFor="gift-code-input" className="sr-only">
                Delivery link or code
              </label>
              <input
                id="gift-code-input"
                type="text"
                value={giftCodeInput}
                onChange={(e) => setGiftCodeInput(e.target.value)}
                placeholder="Paste link or delivery code (e.g. demo-christmas-ready)"
                className="flex-1 rounded-lg border border-[#1C1917]/20 bg-[#FAF7F2] px-4 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#8B1E24] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#1E4635] px-5 py-2.5 text-sm font-medium text-[#FAF7F2] transition-colors hover:bg-[#163528] whitespace-nowrap"
              >
                Open delivery
              </button>
            </form>
            {lookupError && (
              <p role="alert" className="mt-2 text-xs text-[#9F1239]">
                {lookupError}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#57534E]">
              <Link to="/gift/demo-christmas-sealed" className="underline underline-offset-4 hover:text-[#1C1917]">
                Try locked Dec 25 sample
              </Link>
              <Link to="/gift/demo-christmas-ready" className="underline underline-offset-4 hover:text-[#1C1917]">
                Try unlocked sample
              </Link>
              <Link to="/inbox" className="underline underline-offset-4 hover:text-[#1C1917]">
                Start a Secret Christmas Inbox
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:col-span-6">
            <div className="rounded-xl border border-[#1C1917]/10 bg-[#FAF7F2] p-6">
              <Lock className="h-5 w-5 text-[#8B1E24]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-semibold text-[#1C1917]">
                Backend time lock
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Before the scheduled UTC instant, the server refuses to return your letter, photo
                list, captions, or audio files. Changing a phone&apos;s clock forward cannot bypass
                the seal.
              </p>
            </div>

            <div className="rounded-xl border border-[#1C1917]/10 bg-[#FAF7F2] p-6">
              <ShieldCheck className="h-5 w-5 text-[#1E4635]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-lg font-semibold text-[#1C1917]">
                Private media &amp; control
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
                Uploaded photographs and voice notes live in private storage with no permanent
                public URLs. Your separate owner link lets you edit, revoke, or permanently erase
                everything at once.
              </p>
            </div>
          </div>
        </div>
      </section>
    </SiteLayout>
  );
}
