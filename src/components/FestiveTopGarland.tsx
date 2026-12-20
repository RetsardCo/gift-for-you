/**
 * Pinoy Pasko Christmas Lights & Parols Header:
 * Scalloped holiday light wire running across the ENTIRE header strung with
 * glowing multi-color Christmas light bulbs and 6 vibrant handcrafted
 * Filipino Star Parols (with capiz glow, beaded bamboo halos, and colorful tails)
 * spaced gracefully from edge to edge.
 */
export function FestiveTopGarland({ dark = false }: { dark?: boolean; hideCenterParol?: boolean }) {
  // 6 lively colorful Pinoy Parols distributed evenly across the entire 1440px header
  const parols = [
    { x: 120, y: 27, ring: '#E62E43', inner: '#FF6B7D', tailL: '#E62E43', tailR: '#1E9B56', star: '#FFD23F' },
    { x: 360, y: 27, ring: '#1E9B56', inner: '#4FD18B', tailL: '#1E9B56', tailR: '#FFB82E', star: '#FFE052' },
    { x: 600, y: 27, ring: '#2F7CF0', inner: '#6EB0FF', tailL: '#2F7CF0', tailR: '#F04E6A', star: '#FFD23F' },
    { x: 840, y: 27, ring: '#F25270', inner: '#FF8FA3', tailL: '#F25270', tailR: '#24A85F', star: '#FFE052' },
    { x: 1080, y: 27, ring: '#F29A2E', inner: '#FFBF5E', tailL: '#E62E43', tailR: '#2F7CF0', star: '#FFF078' },
    { x: 1320, y: 27, ring: '#8C52E8', inner: '#B88CFF', tailL: '#8C52E8', tailR: '#FFB82E', star: '#FFD23F' },
  ];

  // Lively festive Christmas light bulb colors
  const bulbPalette = ['#F23045', '#FFBF29', '#22B560', '#2E86F5', '#FF6B35', '#F0488A'];

  // Compute glowing Christmas light bulbs along all 6 scalloped swags (avoiding exact parol hangers)
  const bulbs: Array<{ x: number; y: number; color: string; tilt: number }> = [];
  let bulbIdx = 0;
  for (let swag = 0; swag < 6; swag++) {
    const startX = swag * 240;
    const fractions = [0.1, 0.24, 0.37, 0.63, 0.76, 0.9];
    for (const t of fractions) {
      const x = startX + t * 240;
      // Quadratic Bézier sag from y=5 to control y=23 (valley at t=0.5 is y=14)
      const y = 5 * (1 - t) * (1 - t) + 2 * 23 * (1 - t) * t + 5 * t * t;
      const tilt = (t - 0.5) * 24;
      bulbs.push({
        x,
        y,
        color: bulbPalette[bulbIdx % bulbPalette.length],
        tilt,
      });
      bulbIdx++;
    }
  }

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-20 overflow-hidden select-none"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1440 66"
        preserveAspectRatio="xMidYMin slice"
        className="h-[54px] w-full sm:h-[64px]"
      >
        <defs>
          <radialGradient id="parol-core-glow" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#FFFCE6" />
            <stop offset="55%" stopColor="#FFD954" />
            <stop offset="100%" stopColor="#F5A623" />
          </radialGradient>
          <radialGradient id="bulb-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFF7CC" stopOpacity="0.68" />
            <stop offset="65%" stopColor="#FFD452" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFD452" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Main scalloped dark-pine Christmas light cord across the entire header */}
        <path
          d="M 0 5 Q 120 23 240 5 Q 360 23 480 5 Q 600 23 720 5 Q 840 23 960 5 Q 1080 23 1200 5 Q 1320 23 1440 5"
          fill="none"
          stroke={dark ? '#4B6B58' : '#2C5941'}
          strokeWidth="2.5"
          strokeLinecap="round"
        />

        {/* Delicate companion golden twinkle wire */}
        <path
          d="M 0 8 Q 120 26 240 8 Q 360 26 480 8 Q 600 26 720 8 Q 840 26 960 8 Q 1080 26 1200 8 Q 1320 26 1440 8"
          fill="none"
          stroke={dark ? 'rgba(255,214,102,0.45)' : 'rgba(229,170,56,0.5)'}
          strokeWidth="1.1"
          strokeDasharray="3 5"
        />

        {/* Glowing Colorful Christmas Light Bulbs across the entire header */}
        {bulbs.map((b, i) => (
          <g key={i} transform={`translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)}) rotate(${b.tilt.toFixed(1)})`}>
            {/* Soft warm halo glow */}
            <circle cx="0" cy="10" r="10.5" fill="url(#bulb-halo)" />
            {/* Dark green bulb socket */}
            <rect x="-2.2" y="0" width="4.4" height="4.2" rx="1" fill="#234433" />
            {/* Lively glossy Christmas teardrop bulb */}
            <path
              d="M -3.9 8 C -3.9 4.9 -2 3.8 0 3.8 C 2 3.8 3.9 4.9 3.9 8 C 3.9 11.8 1.9 14.5 0 15.2 C -1.9 14.5 -3.9 11.8 -3.9 8 Z"
              fill={b.color}
            />
            {/* Crisp specular highlight glint */}
            <ellipse cx="-1.3" cy="7.7" rx="1" ry="2.2" fill="#FFFFFF" opacity="0.65" />
          </g>
        ))}

        {/* Small bright crest bulbs at swag join points (0..1440) */}
        {[240, 480, 720, 960, 1200].map((cx, idx) => (
          <g key={cx} transform={`translate(${cx}, 5)`}>
            <circle cx="0" cy="8.5" r="9" fill="url(#bulb-halo)" />
            <rect x="-2" y="0" width="4" height="3.8" rx="1" fill="#234433" />
            <circle cx="0" cy="8.8" r="4" fill={bulbPalette[(idx + 1) % bulbPalette.length]} />
            <circle cx="-1.2" cy="7.6" r="1.1" fill="#FFFFFF" opacity="0.7" />
          </g>
        ))}

        {/* 6 Lively Handcrafted Pinoy Star Parols strung across the entire header! */}
        {parols.map((p, idx) => (
          <g key={idx} transform={`translate(${p.x}, ${p.y})`}>
            {/* Tiny hanging loop joining swag valley (y=14 -> local -13) to top of ring */}
            <line x1="0" y1="-13" x2="0" y2="-11" stroke="#2C5941" strokeWidth="1.8" />
            <line x1="0" y1="-13" x2="0" y2="-10" stroke="#D9A03B" strokeWidth="1.1" />

            {/* Soft warm lantern glow behind parol */}
            <circle cx="0" cy="3" r="20" fill="url(#bulb-halo)" />

            {/* Fluttering two-tone Buntot ng Parol (festive paper tails) */}
            <path d="M -5.8 15 Q -9 23 -12 31 L -6.5 28.5 L -4 32.5 Q -3 24 -2.5 16.5 Z" fill={p.tailL} />
            <path d="M 5.8 15 Q 9 23 12 31 L 6.5 28.5 L 4 32.5 Q 3 24 2.5 16.5 Z" fill={p.tailR} />
            <path d="M -1.7 16.5 L -3.2 28 L 0 25.6 L 3.2 28 L 1.7 16.5 Z" fill="#FFD23F" />

            {/* Bamboo outer parol ring */}
            <circle cx="0" cy="3" r="14.8" fill="#FFFBF0" fillOpacity="0.86" stroke={p.ring} strokeWidth="2.3" />
            <circle cx="0" cy="3" r="11.8" fill="none" stroke="#F4B73A" strokeWidth="0.9" strokeDasharray="2.2 2.2" />

            {/* Secondary 5-point festive inner star */}
            <polygon
              points="0,-8.2 2.6,-1.2 9.4,-1 3.9,3.1 5.9,9.8 0,5.9 -5.9,9.8 -3.9,3.1 -9.4,-1 -2.6,-1.2"
              transform="translate(0, 3) rotate(36)"
              fill={p.inner}
              opacity="0.9"
            />

            {/* Primary glowing 5-point Capiz Parol star */}
            <polygon
              points="0,-11.8 3.2,-2.9 12.2,-2.6 5.1,2.8 7.5,11.6 0,6.4 -7.5,11.6 -5.1,2.8 -12.2,-2.6 -3.2,-2.9"
              transform="translate(0, 3)"
              fill="url(#parol-core-glow)"
              stroke="#C97E14"
              strokeWidth="0.85"
              strokeLinejoin="round"
            />

            {/* Glowing capiz center pearl */}
            <circle cx="0" cy="3" r="3.3" fill="#FFFDF5" stroke={p.ring} strokeWidth="1.1" />
            <circle cx="0" cy="3" r="1.4" fill={p.ring} />

            {/* 4 mini capiz rim pearls */}
            {[0, 90, 180, 270].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <circle
                  key={deg}
                  cx={Math.cos(rad) * 14.8}
                  cy={3 + Math.sin(rad) * 14.8}
                  r="1.6"
                  fill="#FFFBF0"
                  stroke={p.ring}
                  strokeWidth="0.75"
                />
              );
            })}
          </g>
        ))}
      </svg>
    </div>
  );
}
