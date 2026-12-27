'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { X, ChevronRight, ChevronDown, Phone, MessageCircle, Moon, Sun, User, LogIn, LogOut, Search } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useThemeStore, THEME_META } from '@/store/themeStore';
import { useAuthStore } from '@/store/authStore';
import { useCustomerStore } from '@/store/customerStore';
import { toast } from 'sonner';

export default function MobileDrawer({ isOpen, onClose, categories = [], festivals = [], occasions = [] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('menu');
  const [expandedCats, setExpandedCats] = useState({});
  const [expandedGroup, setExpandedGroup] = useState('festivals');
  const [drawerSearch, setDrawerSearch] = useState('');
  const theme = useThemeStore((state) => state.theme);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);

  const authInitialized = useAuthStore((state) => state.initialized);
  const authLoading = useAuthStore((state) => state.loading);
  const isSupabaseAuth = useAuthStore((state) => state.isAuthenticated);
  const authUser = useAuthStore((state) => state.user);
  const authLogout = useAuthStore((state) => state.logout);

  const isCustomerAuth = useCustomerStore((state) => state.isAuthenticated);
  const customer = useCustomerStore((state) => state.customer);
  const customerLogout = useCustomerStore((state) => state.logout);

  const isSignedIn = authInitialized && (isSupabaseAuth || isCustomerAuth);
  const displayName = isSignedIn
    ? customer?.name || authUser?.fullName || 'Valued Member'
    : 'Guest User';

  const handleDrawerLogout = async () => {
    await Promise.allSettled([authLogout(), customerLogout()]);
    toast.success('Signed out cleanly.');
    onClose();
    router.push('/');
  };

  // Prevent background scrolling & close on Escape while drawer is open
  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const handleDrawerSearch = (e) => {
    e.preventDefault();
    if (!drawerSearch.trim()) return;
    router.push(`/search?q=${encodeURIComponent(drawerSearch.trim())}`);
    setDrawerSearch('');
    onClose();
  };

  const toggleCategoryAccordion = (catId) => {
    setExpandedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const mobileLinkClass = (active) =>
    `block px-3.5 py-2.5 rounded-lg transition-colors duration-200 ${
      active
        ? 'bg-[var(--nav-blush-bg)] text-[var(--nav-burgundy)] dark:text-[var(--nav-active)] border border-[var(--nav-border-strong)] font-semibold'
        : 'text-[var(--nav-text)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)]'
    }`;

  return (
    <AnimatePresence>
      {isOpen && (
      <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation menu">
        {/* Scrim */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        />

        {/* Slide-Out Luxury Drawer Panel */}
        <motion.div
          initial={{ x: '-100%' }}
          animate={{ x: 0 }}
          exit={{ x: '-100%' }}
          transition={{ type: 'tween', duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
          className="relative w-4/5 max-w-sm bg-[var(--nav-bg)] h-full shadow-2xl flex flex-col z-10 overflow-y-auto border-r border-[var(--nav-border)]"
        >
          {/* Shorter Mobile Combination Mark Logo Header */}
          <div className="mc-drawer-header flex items-center justify-between px-5 py-4 bg-[var(--nav-bg)] border-b border-[var(--nav-border)] transition-colors duration-300">
            <Link
              href="/"
              onClick={onClose}
              aria-label="Muskan Collection — Since 2002 Home"
              className="flex items-center gap-3 min-w-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] rounded-md"
            >
              <div className="w-11 h-11 rounded-full bg-[#FFFDF9] border border-[var(--nav-border-strong)] p-1 overflow-hidden shrink-0 flex items-center justify-center">
                <Image
                  src="/logo/muskan-logo.webp"
                  alt="Muskan Collection Logo"
                  width={900}
                  height={747}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-serif text-[18px] font-semibold tracking-[0.18em] uppercase leading-tight mc-brand-title truncate">
                  Muskan
                </span>
                <span className="font-sans text-xs tracking-[0.22em] text-[var(--nav-subtitle)] uppercase mt-0.5 leading-none truncate">
                  Collection · Since 2002
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 grid place-items-center text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] transition-colors"
              aria-label="Close menu"
            >
              <X className="w-5 h-5 stroke-[1.6]" />
            </button>
          </div>

          {/* Search Bar Inside Drawer */}
          <div className="px-4 py-3 border-b border-[var(--nav-border)] bg-[var(--nav-bg)]">
            <form
              onSubmit={handleDrawerSearch}
              className="flex items-center gap-2 rounded-full border border-[var(--nav-border-strong)] bg-[var(--nav-search-bg)] px-3.5 py-2 focus-within:border-[var(--nav-active)]"
            >
              <Search className="w-4 h-4 text-[var(--nav-active-ink)] shrink-0" />
              <input
                type="search"
                value={drawerSearch}
                onChange={(e) => setDrawerSearch(e.target.value)}
                placeholder="Search lehengas, sarees, couture..."
                aria-label="Search boutique from menu"
                className="mc-inline-search-input w-full text-xs border-0 bg-transparent shadow-none p-0 text-[var(--nav-text)] placeholder:text-[var(--nav-text-muted)] focus:outline-none focus:ring-0"
              />
            </form>
          </div>

          {/* Menu / Categories Switcher */}
          <div className="grid grid-cols-2 border-b border-[var(--nav-border)] text-xs tracking-[0.2em] uppercase">
            <button
              type="button"
              onClick={() => setActiveTab('menu')}
              className={`py-3.5 text-center border-b-2 transition-colors ${
                activeTab === 'menu'
                  ? 'border-[var(--nav-active)] text-[var(--nav-burgundy)] dark:text-[var(--nav-active)] bg-[var(--nav-blush-bg)] font-semibold'
                  : 'border-transparent text-[var(--nav-text-muted)]'
              }`}
            >
              Menu
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`py-3.5 text-center border-b-2 transition-colors ${
                activeTab === 'categories'
                  ? 'border-[var(--nav-active)] text-[var(--nav-burgundy)] dark:text-[var(--nav-active)] bg-[var(--nav-blush-bg)] font-semibold'
                  : 'border-transparent text-[var(--nav-text-muted)]'
              }`}
            >
              Categories
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 py-5 px-4 overflow-y-auto">
            {activeTab === 'menu' ? (
              <div className="space-y-1.5 text-sm">
                {/* Account / Guest User Card */}
                <div className="mb-3 p-3.5 rounded-xl border border-[var(--nav-border)] bg-[var(--nav-blush-bg)] flex items-center justify-between gap-3">
                  <Link
                    href={isSignedIn ? '/account' : '/login'}
                    onClick={onClose}
                    className="flex items-center gap-3 min-w-0 flex-1"
                  >
                    <div className="w-10 h-10 rounded-full border border-[#D4AF37]/50 bg-[#FFFFFF] dark:bg-[#0A0908] flex items-center justify-center shrink-0 text-[#171717] dark:text-[#F5F1EA] font-serif text-sm overflow-hidden">
                      {isSignedIn && customer?.profilePhoto ? (
                        <img
                          src={customer.profilePhoto}
                          alt={displayName}
                          className="w-full h-full object-cover"
                        />
                      ) : isSignedIn ? (
                        <span>
                          {displayName
                            .split(' ')
                            .map((w) => w[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </span>
                      ) : (
                        <User className="w-4 h-4 text-[#B69A69]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#171717] dark:text-[#F8F5EF] truncate">
                        {authInitialized || !authLoading ? displayName : 'Checking session...'}
                      </p>
                      <p className="text-[11px] text-[#77716B] dark:text-[#BDB5A8] truncate">
                        {isSignedIn ? 'View My Profile & Orders' : 'Sign in to view My Profile'}
                      </p>
                    </div>
                  </Link>

                  {isSignedIn ? (
                    <button
                      type="button"
                      onClick={handleDrawerLogout}
                      title="Logout"
                      aria-label="Logout"
                      className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  ) : (
                    <Link
                      href="/login"
                      onClick={onClose}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#78172F] hover:bg-[#941C3C] text-[#FFF9F5] border border-[#D9B96E] text-[11px] font-medium uppercase tracking-wider shrink-0 transition-colors"
                    >
                      <LogIn className="w-3 h-3" />
                      <span>Login</span>
                    </Link>
                  )}
                </div>

                {/* Main Navigation Highlights */}
                <div className="pb-2 mb-2 border-b border-[var(--nav-border)] space-y-1">
                  <p className="px-3.5 pt-1 pb-1 text-[10px] tracking-[0.2em] uppercase font-semibold text-[#B69A69]">
                    Atelier
                  </p>
                  <Link href="/collections" onClick={onClose} className={mobileLinkClass(pathname === '/collections')}>
                    Couture
                  </Link>
                  <Link href="/category/bridal" onClick={onClose} className={mobileLinkClass(pathname === '/category/bridal')}>
                    Bridal Atelier
                  </Link>
                  <Link href="/#film" onClick={onClose} className={mobileLinkClass(false)}>
                    Becoming Film ✦
                  </Link>
                </div>

                <Link href="/" onClick={onClose} className={mobileLinkClass(pathname === '/')}>
                  Home
                </Link>
                <Link
                  href="/new-arrivals"
                  onClick={onClose}
                  className={mobileLinkClass(pathname === '/new-arrivals')}
                >
                  New Arrivals
                </Link>
                <Link
                  href="/category/lehengas"
                  onClick={onClose}
                  className={mobileLinkClass(pathname === '/category/lehengas')}
                >
                  Ethnic Wear
                </Link>
                <Link
                  href="/category/western-wear"
                  onClick={onClose}
                  className={mobileLinkClass(pathname === '/category/western-wear')}
                >
                  Western Wear
                </Link>
                <Link
                  href="/collections"
                  onClick={onClose}
                  className={mobileLinkClass(pathname === '/collections')}
                >
                  Collections
                </Link>
                <Link
                  href="/festival"
                  onClick={onClose}
                  className={mobileLinkClass(pathname.startsWith('/festival'))}
                >
                  Festival Special
                </Link>

                {/* Accordion: Festival Specials */}
                {festivals.length > 0 && (
                  <div className="pt-3 mt-2 border-t border-[#DDD6CA] dark:border-[#2e2b26]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedGroup((prev) => (prev === 'festivals' ? '' : 'festivals'))
                      }
                      className="w-full flex items-center justify-between py-2 px-2 text-xs tracking-[0.2em] uppercase text-[#B69A69]"
                    >
                      <span>Festivals</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          expandedGroup === 'festivals' ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {expandedGroup === 'festivals' && (
                      <div className="space-y-1 pl-2 pb-2">
                        {festivals.map((f) => (
                          <Link
                            key={f.id}
                            href={`/festival/${f.slug}`}
                            onClick={onClose}
                            className="flex items-center justify-between py-1.5 px-2 text-xs text-[#252525]/80 dark:text-[#F8F5EF]/80 hover:text-[#B69A69]"
                          >
                            <span>{f.name}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#DDD6CA]" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Accordion: Occasions */}
                {occasions.length > 0 && (
                  <div className="pt-2 border-t border-[#DDD6CA] dark:border-[#2e2b26]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedGroup((prev) => (prev === 'occasions' ? '' : 'occasions'))
                      }
                      className="w-full flex items-center justify-between py-2 px-2 text-xs tracking-[0.2em] uppercase text-[#B69A69]"
                    >
                      <span>Occasions</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${
                          expandedGroup === 'occasions' ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {expandedGroup === 'occasions' && (
                      <div className="space-y-1 pl-2 pb-2">
                        {occasions.map((o) => (
                          <Link
                            key={o.id}
                            href={`/occasion/${o.slug}`}
                            onClick={onClose}
                            className="flex items-center justify-between py-1.5 px-2 text-xs text-[#252525]/80 dark:text-[#F8F5EF]/80 hover:text-[#B69A69]"
                          >
                            <span>{o.name}</span>
                            <ChevronRight className="w-3.5 h-3.5 text-[#DDD6CA]" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-3 mt-2 border-t border-[#DDD6CA] dark:border-[#2e2b26] space-y-1">
                  <Link
                    href="/sale"
                    onClick={onClose}
                    className={`block px-3.5 py-2 text-[#B69A69] ${
                      pathname === '/sale' ? 'bg-[#FFFFFF] border border-[#DDD6CA]' : ''
                    }`}
                  >
                    Sale &amp; Offers
                  </Link>
                  <Link
                    href="/blogs"
                    onClick={onClose}
                    className={mobileLinkClass(pathname.startsWith('/blogs'))}
                  >
                    Fashion Journal &amp; Blogs
                  </Link>
                  <Link href="/about" onClick={onClose} className={mobileLinkClass(pathname === '/about')}>
                    About Us
                  </Link>
                  <Link href="/contact" onClick={onClose} className={mobileLinkClass(pathname === '/contact')}>
                    Contact Us
                  </Link>
                  <Link
                    href="/track-order"
                    onClick={onClose}
                    className={mobileLinkClass(pathname === '/track-order')}
                  >
                    Track Order
                  </Link>
                </div>
              </div>
            ) : (
              /* Accordion-Style Category Menus with Subcategories */
              <div className="divide-y divide-[#DDD6CA] dark:divide-[#2e2b26]">
                {categories.map((cat) => {
                  const hasSubs = cat.subcategories && cat.subcategories.length > 0;
                  const isExpanded = Boolean(expandedCats[cat.id]);

                  return (
                    <div key={cat.id} className="py-1">
                      <div className="flex items-center justify-between">
                        <Link
                          href={`/category/${cat.slug}`}
                          onClick={onClose}
                          className="flex-1 py-2.5 px-2 text-sm text-[#252525] dark:text-[#F8F5EF] hover:text-[#B69A69] transition-colors"
                        >
                          {cat.name}
                        </Link>
                        {hasSubs && (
                          <button
                            type="button"
                            onClick={() => toggleCategoryAccordion(cat.id)}
                            className="p-2 text-[#252525]/70 dark:text-[#F8F5EF]/70 hover:text-[#B69A69] transition-colors"
                            aria-expanded={isExpanded}
                            aria-label={`Toggle ${cat.name} subcategories`}
                          >
                            <ChevronDown
                              className={`w-4 h-4 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-[#B69A69]' : ''
                              }`}
                            />
                          </button>
                        )}
                      </div>

                      {hasSubs && isExpanded && (
                        <div className="pl-4 pb-2.5 space-y-1.5 border-l border-[#B69A69]/40 ml-2">
                          {cat.subcategories.map((sub) => (
                            <Link
                              key={sub.id}
                              href={`/category/${cat.slug}?subcategory=${encodeURIComponent(sub.slug)}`}
                              onClick={onClose}
                              className="block py-1 text-xs text-[#252525]/75 dark:text-[#F8F5EF]/75 hover:text-[#B69A69]"
                            >
                              {sub.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Utility & Concierge Strip */}
          <div className="p-5 border-t border-[#DDD6CA] dark:border-[#2e2b26] bg-[#FFFFFF]/65 dark:bg-[#111111]/60 space-y-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full flex items-center justify-center gap-2 py-2.5 border border-[var(--nav-border)] bg-[var(--nav-bg)] text-[var(--nav-text)] hover:border-[var(--nav-active)] hover:text-[var(--nav-active)] text-xs tracking-[0.2em] uppercase transition-colors"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  <span>{THEME_META.light.label}</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span>{THEME_META.dark.label}</span>
                </>
              )}
            </button>
            <a
              href="https://wa.me/919829356967?text=Hello%20Muskan%20Collection,%20I%20have%20an%20enquiry"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-[#25a35a] hover:bg-[#1f8a4b] text-white text-xs tracking-[0.2em] uppercase transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Atelier</span>
            </a>
            <a
              href="tel:+919829356967"
              className="w-full flex items-center justify-center gap-2 py-2.5 border border-[#171717] dark:border-[#F8F5EF] text-[#171717] dark:text-[#F8F5EF] hover:bg-[#171717] hover:text-white text-xs tracking-[0.2em] uppercase transition-colors"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call Boutique</span>
            </a>
            <p className="text-xs text-center text-[#252525]/65 dark:text-[#F8F5EF]/60 pt-1 tracking-wide">
              Since 2002 · Founder: Piyush Jethani
            </p>
          </div>
        </motion.div>
      </div>
      )}
    </AnimatePresence>
  );
}
