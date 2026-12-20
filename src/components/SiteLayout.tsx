import { useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, useRouter } from '../utils/router';

interface SiteLayoutProps {
  children: ReactNode;
  variant?: 'default' | 'dark-room';
  hideFooter?: boolean;
}

/**
 * Shared site shell adhering strictly to the 3-zone Top Bar Contract:
 * [Single-line Brand Wordmark] — [4 single-line text nav links] — [1 primary CTA]
 */
export function SiteLayout({ children, variant = 'default', hideFooter = false }: SiteLayoutProps) {
  const { pathname, navigate } = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isDark = variant === 'dark-room';

  const navLinks = [
    { label: 'How it works', to: '/#how-it-works' },
    { label: 'Open a gift', to: '/#open-gift' },
    { label: 'Secret inbox', to: '/inbox' },
    { label: 'Manage', to: '/manage' },
  ];

  const handleNavClick = (to: string) => {
    setMobileMenuOpen(false);
    if (to.startsWith('/#')) {
      const id = to.slice(2);
      if (pathname === '/') {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
      } else {
        navigate('/');
        setTimeout(() => {
          document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
      return;
    }
    navigate(to);
  };

  return (
    <div
      className={`flex min-h-screen flex-col ${
        isDark ? 'bg-[#131C18] text-[#FAF7F2]' : 'bg-[#FAF7F2] text-[#1C1917]'
      }`}
    >
      <header
        className={`sticky top-0 z-40 border-b ${
          isDark
            ? 'border-white/10 bg-[#131C18]/95 text-[#FAF7F2]'
            : 'border-[#1C1917]/10 bg-[#FAF7F2]/95 text-[#1C1917]'
        }`}
      >
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-5 py-3.5 sm:px-8">
          {/* Zone 1: Single-line brand lockup with uploaded Gift For You logo */}
          <Link
            to="/"
            className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/6f2c9b3c-a5bc-4a19-afde-b5b0944e4103_7bbac2ae.webp"
              alt="Gift For You logo"
              className="h-8 w-8 shrink-0 object-contain drop-shadow-xs"
            />
            <span>Gift For You</span>
          </Link>

          {/* Zone 2: 4 clean single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className={`hidden md:flex items-center gap-7 text-sm font-medium ${
              isDark ? 'text-[#D6CEC2]' : 'text-[#57534E]'
            }`}
          >
            {navLinks.map((item) => {
              const active = item.to !== '/' && !item.to.startsWith('/#') && pathname.startsWith(item.to);
              return (
                <a
                  key={item.to}
                  href={item.to}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.to);
                  }}
                  className={`whitespace-nowrap shrink-0 underline-offset-4 transition-colors hover:underline ${
                    active
                      ? isDark
                        ? 'text-[#FAF7F2] underline'
                        : 'text-[#1C1917] underline'
                      : isDark
                        ? 'hover:text-[#FAF7F2]'
                        : 'hover:text-[#1C1917]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA + mobile menu toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/create"
              className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#8B1E24] px-4 py-2 text-sm font-medium text-[#FAF7F2] whitespace-nowrap shrink-0 transition-colors hover:bg-[#70161B]"
            >
              Create delivery
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border md:hidden ${
                isDark
                  ? 'border-white/15 text-[#FAF7F2] hover:bg-white/10'
                  : 'border-[#1C1917]/15 text-[#1C1917] hover:bg-[#F3EDE3]'
              }`}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileMenuOpen && (
          <div
            className={`border-t px-5 py-4 md:hidden ${
              isDark
                ? 'border-white/10 bg-[#131C18] text-[#FAF7F2]'
                : 'border-[#1C1917]/10 bg-[#FAF7F2] text-[#1C1917]'
            }`}
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-2">
              {navLinks.map((item) => (
                <a
                  key={item.to}
                  href={item.to}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.to);
                  }}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-black/5"
                >
                  {item.label}
                </a>
              ))}
              <Link
                to="/create"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 inline-flex items-center justify-center rounded-lg bg-[#8B1E24] px-4 py-2.5 text-sm font-medium text-[#FAF7F2]"
              >
                Create delivery
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {!hideFooter && (
        <footer
          className={`border-t ${
            isDark
              ? 'border-white/10 bg-[#0F1613] text-[#B8B0A4]'
              : 'border-[#1C1917]/10 bg-[#F3EDE3] text-[#57534E]'
          }`}
        >
          <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <img
                  src="/assets/aistudio/6f2c9b3c-a5bc-4a19-afde-b5b0944e4103_7bbac2ae.webp"
                  alt=""
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 object-contain"
                />
                <p className={`font-display text-base font-semibold ${isDark ? 'text-[#FAF7F2]' : 'text-[#1C1917]'}`}>
                  Gift For You
                </p>
              </div>
              <p className="mt-1 max-w-md text-xs leading-relaxed">
                Private digital letters sealed by a server-enforced time lock. Drafts expire after 30
                inactive days; published deliveries expire 90 days after their scheduled opening time.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium">
              <Link to="/create" className="hover:underline">
                Create delivery
              </Link>
              <Link to="/inbox" className="hover:underline">
                Secret inbox
              </Link>
              <Link to="/manage" className="hover:underline">
                Owner management
              </Link>
              <Link to="/privacy" className="hover:underline">
                Privacy
              </Link>
              <Link to="/terms" className="hover:underline">
                Terms
              </Link>
              <Link to="/report" className="hover:underline">
                Report abuse
              </Link>
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
