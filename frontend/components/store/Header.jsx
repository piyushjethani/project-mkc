'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, usePathname } from 'next/navigation';
import {
  Search,
  Heart,
  ShoppingBag,
  User,
  Menu,
  X,
  Moon,
  Sun,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { useCustomerStore } from '@/store/customerStore';
import { useAuthStore } from '@/store/authStore';
import { useThemeStore, THEME_META } from '@/store/themeStore';
import { toast } from 'sonner';
import MobileDrawer from './MobileDrawer';
import NotificationBell from './NotificationBell';

export default function Header({ categories = [], festivals = [], occasions = [] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [compact, setCompact] = useState(false);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [elevated, setElevated] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeDropdown, setActiveDropdown] = useState(null); // 'collections' | 'ethnic' | 'western' | 'occasions' | null
  const [hoveredTile, setHoveredTile] = useState(null);
  const [hydrated, setHydrated] = useState(false);
  const searchInputRef = useRef(null);
  const lastScrollYRef = useRef(0);

  const cartItemsCount = useCartStore((state) => state.getTotalItems());
  const openCart = useCartStore((state) => state.openCart);
  const wishlistItemsCount = useWishlistStore((state) => state.getTotalItems());
  const isCustomerAuthenticated = useCustomerStore((state) => state.isAuthenticated);
  const customer = useCustomerStore((state) => state.customer);
  const isSupabaseAuth = useAuthStore((state) => state.isAuthenticated);
  const authUser = useAuthStore((state) => state.user);
  const authInitialized = useAuthStore((state) => state.initialized);
  const accountSignedIn = hydrated && authInitialized && (isSupabaseAuth || isCustomerAuthenticated);
  const accountDisplayName = customer?.name || authUser?.fullName || null;
  const showIconLabels = hydrated && !accountSignedIn;
  const [isSmUp, setIsSmUp] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 640px)');
    const update = () => setIsSmUp(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const showResponsiveLabels = showIconLabels && isSmUp;
  const accountHref = accountSignedIn ? '/account' : '/login';
  const theme = useThemeStore((state) => state.theme);
  const mountedTheme = useThemeStore((state) => state.mounted);
  const initTheme = useThemeStore((state) => state.initTheme);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);

  useEffect(() => {
    setHydrated(true);
    initTheme();
  }, [initTheme]);

  const handleThemeToggle = () => {
    const nextTheme = toggleTheme();
    toast.success(`Theme: ${THEME_META[nextTheme]?.label || nextTheme}`);
  };

  // Smart scroll: hide smoothly on downward scroll, reveal cleanly on upward scroll
  useEffect(() => {
    lastScrollYRef.current = window.scrollY || 0;
    let ticking = false;

    const handleScroll = () => {
      if (ticking) return;
      ticking = true;

      window.requestAnimationFrame(() => {
        const currentY = Math.max(0, window.scrollY || 0);
        const delta = currentY - lastScrollYRef.current;

        setCompact(currentY > 75);
        setElevated(currentY > 18);

        if (currentY <= 75 || searchOpen || mobileDrawerOpen) {
          setHeaderVisible(true);
          lastScrollYRef.current = currentY;
        } else if (delta > 8) {
          setHeaderVisible(false);
          setActiveDropdown(null);
          lastScrollYRef.current = currentY;
        } else if (delta < -6) {
          setHeaderVisible(true);
          lastScrollYRef.current = currentY;
        }

        ticking = false;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [searchOpen, mobileDrawerOpen]);

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveDropdown(null);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setActiveDropdown(null);
    setSearchOpen(false);
    setHeaderVisible(true);
  }, [pathname]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchOpen(false);
    }
  };

  const ethnicCategories = categories.filter((c) =>
    ['lehengas', 'sarees', 'kurta-sets', 'suits', 'bridal', 'dhupata'].includes(c.slug)
  );
  const westernCategories = categories.filter((c) =>
    ['western-wear', 'gowns'].includes(c.slug)
  );

  const isActivePath = (key) => {
    if (key === 'home') return pathname === '/';
    if (key === 'new-arrivals') return pathname === '/new-arrivals';
    if (key === 'ethnic') {
      return ['/category/lehengas', '/category/sarees', '/category/kurta-sets', '/category/suits', '/category/dhupata'].includes(
        pathname
      );
    }
    if (key === 'western') {
      return ['/category/western-wear', '/category/gowns'].includes(pathname);
    }
    if (key === 'collections') return pathname === '/collections' || activeDropdown === 'collections';
    if (key === 'festival') return pathname.startsWith('/festival');
    if (key === 'occasions') return pathname.startsWith('/occasion') || activeDropdown === 'occasions';
    if (key === 'sale') return pathname === '/sale';
    if (key === 'blogs') return pathname.startsWith('/blogs');
    if (key === 'about') return pathname === '/about';
    if (key === 'contact') return pathname === '/contact';
    return false;
  };

  const navLinkStyle = (active) =>
    `group relative inline-flex items-center gap-1 py-2.5 xl:py-3 text-[11px] lg:text-[11.5px] xl:text-[12px] min-[1440px]:text-[13px] tracking-[0.06em] xl:tracking-[0.08em] uppercase transition-colors duration-200 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] rounded-sm ${
      active
        ? 'font-semibold text-[var(--nav-active-ink)]'
        : 'font-medium text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)]'
    }`;

  const underlineStyle = (active) =>
    `pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--nav-active)] origin-center transition-transform duration-300 ${
      active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
    }`;

  const megaTiles = [
    {
      label: categories[0]?.name || 'Lehengas',
      href: `/category/${categories[0]?.slug || 'lehengas'}`,
      image: categories[0]?.image || '/images/in-mc/ananya-navya.jpg',
    },
    {
      label: categories[1]?.name || 'Sarees',
      href: `/category/${categories[1]?.slug || 'sarees'}`,
      image: categories[1]?.image || '/images/in-mc/sharvari-wagh.jpg',
    },
    {
      label: categories[2]?.name || 'Couture',
      href: `/category/${categories[2]?.slug || 'bridal'}`,
      image: categories[2]?.image || '/images/in-mc/vaani-kapoor.jpg',
    },
  ];

  const activeDropdownCategoryList =
    activeDropdown === 'ethnic'
      ? ethnicCategories.length > 0
        ? ethnicCategories
        : categories.slice(0, 4)
      : westernCategories.length > 0
        ? westernCategories
        : categories.slice(4, 6);

  return (
    <>
      <header
        data-testid="main-navbar"
        onMouseLeave={() => {
          setActiveDropdown(null);
          setHoveredTile(null);
        }}
        className={`mc-store-header sticky top-0 z-40 w-full bg-[var(--nav-bg)] text-[var(--nav-text)] border-b border-[var(--nav-border)] transition-[transform,box-shadow,background-color,color,border-color] duration-300 ease-out motion-reduce:transition-none will-change-transform ${
          headerVisible ? 'translate-y-0' : '-translate-y-full pointer-events-none'
        } ${elevated && headerVisible ? 'shadow-[0_10px_28px_-14px_rgba(120,23,47,0.18)]' : ''}`}
      >
        {/* Row 1: Main Branding Navbar (Logo | Center Couture Links | Inline Search + Icons) */}
        <div
          className={`max-w-[1440px] mx-auto flex items-center justify-between px-2.5 min-[375px]:px-3.5 sm:px-6 lg:px-8 xl:px-12 gap-1.5 sm:gap-3 lg:gap-4 transition-all duration-300 ${
            compact ? 'py-2' : 'py-2.5 sm:py-3.5'
          }`}
        >
          {/* Left: Existing Logo + Brand Wordmark (always show full company name) */}
          <div className="flex items-center shrink-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-[375px]:gap-2 sm:gap-3.5 group rounded-md px-0.5 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)]"
              aria-label="Muskan Collection — Since 2002 Home"
            >
              <div className="relative w-7 h-7 min-[375px]:w-8 min-[375px]:h-8 sm:w-11 sm:h-11 rounded-full bg-[#FFFDF9] border border-[var(--nav-border-strong)] p-0.5 sm:p-1 overflow-hidden shrink-0 flex items-center justify-center shadow-[0_2px_10px_rgba(198,160,74,0.22)] transition-transform duration-300 group-hover:scale-[1.04]">
                <Image
                  src="/logo/muskan-logo.webp"
                  alt="Muskan Collection Logo"
                  width={900}
                  height={747}
                  priority
                  className="w-full h-full object-contain"
                />
              </div>

              <div className="flex flex-col items-start">
                <span className="font-serif text-[10px] min-[375px]:text-[11.5px] min-[430px]:text-[13.5px] sm:text-[18px] lg:text-[20px] xl:text-[23px] font-semibold tracking-[0.02em] min-[375px]:tracking-[0.04em] sm:tracking-[0.12em] uppercase leading-tight mc-brand-title whitespace-nowrap">
                  Muskan Collection
                </span>
                <span className="font-sans text-[7.5px] min-[375px]:text-[8.5px] sm:text-[10.5px] tracking-[0.16em] sm:tracking-[0.3em] text-[var(--nav-subtitle)] uppercase leading-none mt-0.5 sm:mt-1 font-medium whitespace-nowrap">
                  Since 2002
                </span>
              </div>
            </Link>
          </div>

          {/* Center: Brand Categories (Desktop) */}
          <div className="hidden lg:flex items-center justify-center gap-4 xl:gap-5 text-[11px] xl:text-[12px] tracking-[0.12em] uppercase font-medium shrink-0">
            <Link
              href="/collections"
              className={`pb-0.5 border-b-2 transition-colors duration-200 whitespace-nowrap ${
                pathname !== '/category/bridal'
                  ? 'border-[var(--nav-active)] text-[var(--nav-active-ink)] font-semibold'
                  : 'border-transparent text-[var(--nav-text)] hover:text-[var(--nav-active-ink)]'
              }`}
            >
              Couture
            </Link>
            <Link
              href="/category/bridal"
              className={`px-3 py-1.5 rounded-md border transition-all duration-200 whitespace-nowrap ${
                pathname === '/category/bridal'
                  ? 'bg-[var(--nav-blush-bg)] border-[var(--nav-border-strong)] text-[var(--nav-burgundy)] dark:text-[var(--nav-active)] font-semibold shadow-xs'
                  : 'bg-[var(--nav-blush-bg)] border-[var(--nav-border)] text-[var(--nav-text)] hover:border-[var(--nav-border-strong)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)]'
              }`}
            >
              Bridal Atelier
            </Link>
            <Link
              href="/#film"
              className="inline-flex items-start gap-0.5 pb-0.5 border-b-2 border-transparent text-[var(--nav-text)] hover:text-[var(--nav-active-ink)] hover:border-[var(--nav-active)] transition-colors duration-200 whitespace-nowrap"
            >
              <span>Becoming Film</span>
              <span aria-hidden="true" className="text-[10px] leading-none text-[var(--nav-active)] -mt-0.5">✦</span>
            </Link>
          </div>

          {/* Right: Inline Gold-Bordered Search + Theme Pill + Account + Wishlist + Bag */}
          <div className="flex items-center justify-end gap-0.5 min-[375px]:gap-1 sm:gap-2.5 shrink-0">
            {/* Inline Search Input (Desktop / Tablet) */}
            <form
              onSubmit={handleSearchSubmit}
              className="hidden md:flex items-center gap-2 rounded-full border border-[var(--nav-border-strong)] bg-[var(--nav-search-bg)] px-3 py-1.5 w-[160px] md:w-[175px] lg:w-[205px] xl:w-[245px] focus-within:border-[var(--nav-active)] focus-within:ring-2 focus-within:ring-amber-500/20 transition-all duration-200 shadow-[0_1px_4px_rgba(198,160,74,0.08)]"
            >
              <Search className="w-4 h-4 text-[var(--nav-active-ink)] stroke-[1.7] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lehengas, sarees, couture..."
                aria-label="Search boutique"
                className="mc-inline-search-input w-full text-xs text-[var(--nav-text)] placeholder:text-[var(--nav-text-muted)] focus:outline-none font-normal"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[var(--nav-text-muted)] hover:text-[var(--nav-text)] shrink-0"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {/* Mobile Search Toggle Icon */}
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              className="md:hidden w-6 h-6 min-[375px]:w-7 min-[375px]:h-7 grid place-items-center rounded-md text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] shrink-0"
              aria-label="Search boutique"
              title="Search boutique"
              aria-expanded={searchOpen}
            >
              {searchOpen ? (
                <X className="w-3.5 h-3.5 min-[375px]:w-4 min-[375px]:h-4 stroke-[1.6]" />
              ) : (
                <Search className="w-3.5 h-3.5 min-[375px]:w-4 min-[375px]:h-4 stroke-[1.6]" />
              )}
            </button>

            {/* Light / Dark Mode Compact Button (tiny mobile < 430px) + Pill Toggle (430px+) */}
            <button
              type="button"
              onClick={handleThemeToggle}
              className="min-[430px]:hidden w-6 h-6 min-[375px]:w-7 min-[375px]:h-7 grid place-items-center rounded-full border border-[var(--nav-border-strong)] bg-[var(--nav-blush-bg)] text-[var(--nav-active-ink)] transition-colors shrink-0"
              aria-label={mountedTheme && theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title="Toggle light / dark theme"
            >
              {mountedTheme && theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 stroke-[1.8]" />
              ) : (
                <Moon className="w-3.5 h-3.5 stroke-[1.8]" />
              )}
            </button>
            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={handleThemeToggle}
              className="hidden min-[430px]:inline-flex items-center gap-1 p-0.5 rounded-full border border-[var(--nav-border-strong)] bg-[var(--nav-blush-bg)] transition-all duration-300 hover:border-[var(--nav-border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] shrink-0"
              aria-label={mountedTheme && theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={
                mountedTheme
                  ? `Theme: ${THEME_META[theme]?.label || THEME_META.light.label}`
                  : 'Toggle light / dark theme'
              }
            >
              <span
                className={`w-6 h-6 rounded-full grid place-items-center transition-all duration-300 ${
                  !mountedTheme || theme === 'light'
                    ? 'bg-[var(--nav-search-bg)] text-[var(--nav-active-ink)] shadow-xs border border-[var(--nav-border)]'
                    : 'text-[var(--nav-text-muted)] opacity-65'
                }`}
              >
                <Sun className="w-3.5 h-3.5 stroke-[1.8]" />
              </span>
              <span
                className={`w-6 h-6 rounded-full grid place-items-center transition-all duration-300 ${
                  mountedTheme && theme === 'dark'
                    ? 'bg-[#D4AF37] text-[#111111] shadow-xs'
                    : 'text-[var(--nav-burgundy)] opacity-75'
                }`}
              >
                <Moon className="w-3.5 h-3.5 stroke-[1.8]" />
              </span>
            </button>

            {/* Notifications Bell */}
            <NotificationBell isSignedIn={accountSignedIn} showLabel={showResponsiveLabels} />

            {/* User Profile / Login */}
            <Link
              href={accountHref}
              className={`group/acct relative hidden sm:inline-flex flex-col items-center justify-center rounded-md text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] hover:-translate-y-[1px] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] ${
                showIconLabels ? 'min-w-[40px] px-1 py-0.5' : 'w-9 h-9'
              }`}
              title={
                accountSignedIn
                  ? `${accountDisplayName || 'My'} — My Profile`
                  : 'Guest User — Login / Create Account'
              }
              aria-label={
                accountSignedIn
                  ? `${accountDisplayName || 'Member'} — My Profile`
                  : 'Guest User — Login'
              }
            >
              <span className="relative inline-flex items-center justify-center w-6 h-6">
                <User className="w-[20px] h-[20px] stroke-[1.5]" />
                {accountSignedIn && (
                  <span className="absolute top-0 right-0 w-2 h-2 rounded-full bg-[var(--nav-active)] transition-opacity duration-300" />
                )}
              </span>
              <span
                className={`text-[10px] font-medium tracking-[0.04em] leading-none whitespace-nowrap overflow-hidden transition-all duration-300 ease-out ${
                  showIconLabels ? 'max-h-4 opacity-100 mt-0.5' : 'max-h-0 opacity-0 mt-0'
                }`}
              >
                Login
              </span>
              {hydrated && (
                <span className="pointer-events-none opacity-0 group-hover/acct:opacity-100 transition-opacity duration-200 absolute top-full mt-1.5 right-0 px-2.5 py-1 rounded bg-[var(--nav-tooltip-bg)] border border-[var(--nav-border)] text-[10px] tracking-[0.08em] uppercase text-[var(--nav-text)] whitespace-nowrap shadow-lg z-50">
                  {accountSignedIn ? `${accountDisplayName || 'Member'} · My Profile` : 'Guest User'}
                </span>
              )}
            </Link>

            {/* Wishlist */}
            <Link
              href="/wishlist"
              className={`relative hidden sm:inline-flex flex-col items-center justify-center rounded-md text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] hover:-translate-y-[1px] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] ${
                showIconLabels ? 'min-w-[42px] px-1 py-0.5' : 'w-9 h-9'
              }`}
              title="Wishlist"
              aria-label="Wishlist"
            >
              <span className="relative inline-flex items-center justify-center w-6 h-6">
                <Heart className="w-[20px] h-[20px] stroke-[1.5]" />
                {hydrated && wishlistItemsCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[17px] h-[17px] px-1 rounded-full bg-[var(--nav-active)] text-[#FFF9F5] dark:text-[#111111] text-[10px] font-semibold grid place-items-center leading-none">
                    {wishlistItemsCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] font-medium tracking-[0.04em] leading-none whitespace-nowrap overflow-hidden transition-all duration-300 ease-out ${
                  showIconLabels ? 'max-h-4 opacity-100 mt-0.5' : 'max-h-0 opacity-0 mt-0'
                }`}
              >
                Wishlist
              </span>
            </Link>

            {/* Shopping Bag / Cart */}
            <button
              type="button"
              onClick={openCart}
              className={`relative inline-flex flex-col items-center justify-center rounded-md text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] hover:-translate-y-[1px] transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)] ${
                showResponsiveLabels ? 'min-w-[38px] px-1 py-0.5' : 'w-6 h-6 min-[375px]:w-7 min-[375px]:h-7 sm:w-9 sm:h-9'
              }`}
              title="Shopping Bag"
              aria-label="Open shopping bag"
            >
              <span className="relative inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6">
                <ShoppingBag className="w-[16px] h-[16px] min-[375px]:w-[18px] min-[375px]:h-[18px] sm:w-[20px] sm:h-[20px] stroke-[1.5]" />
                {hydrated && (
                  <span
                    className={`absolute -top-1.5 -right-2 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-semibold grid place-items-center leading-none transition-colors ${
                      cartItemsCount > 0
                        ? 'bg-[#941C3C] text-[#FFF9F5]'
                        : 'bg-[var(--nav-badge-empty-bg)] text-[var(--nav-badge-empty-text)] border border-[var(--nav-border)]'
                    }`}
                  >
                    {cartItemsCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] font-medium tracking-[0.04em] leading-none whitespace-nowrap overflow-hidden transition-all duration-300 ease-out ${
                  showResponsiveLabels ? 'max-h-4 opacity-100 mt-0.5' : 'max-h-0 opacity-0 mt-0'
                }`}
              >
                Cart
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden w-6 h-6 min-[375px]:w-7 min-[375px]:h-7 sm:w-9 sm:h-9 grid place-items-center rounded-md text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] transition-colors ml-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nav-active)]"
              title="Open menu"
              aria-label="Open mobile navigation menu"
            >
              <Menu className="w-[18px] h-[18px] min-[375px]:w-[20px] min-[375px]:h-[20px] sm:w-[22px] sm:h-[22px] stroke-[1.6]" />
            </button>
          </div>
        </div>

        {/* Expandable Underline Search Strip (Mobile / Small Tablet) */}
        {searchOpen && (
          <div className="md:hidden border-t border-[var(--nav-border)] bg-[var(--nav-bg)] px-4 py-3 transition-colors duration-200">
            <form
              onSubmit={handleSearchSubmit}
              className="max-w-xl mx-auto flex items-center gap-2 rounded-full border border-[var(--nav-border-strong)] bg-[var(--nav-search-bg)] px-3.5 py-1.5 focus-within:border-[var(--nav-active)] transition-colors duration-200"
            >
              <Search className="w-4 h-4 text-[var(--nav-active-ink)] stroke-[1.6] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lehengas, sarees, couture..."
                className="mc-inline-search-input flex-1 text-sm font-normal text-[var(--nav-text)] placeholder:text-[var(--nav-text-muted)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs tracking-[0.12em] uppercase text-[var(--nav-text-muted)] hover:text-[var(--nav-text)]"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                className="text-xs tracking-[0.14em] uppercase font-semibold text-[var(--nav-burgundy)] dark:text-[var(--nav-active)] pl-1 transition-colors"
              >
                Go
              </button>
            </form>
          </div>
        )}

        {/* Row 2: Main Category Navigation */}
        <nav
          data-testid="category-navbar"
          aria-label="Primary"
          className="hidden lg:block border-t border-[var(--nav-border)] bg-[var(--nav-bar-bg)] transition-colors duration-300"
        >
          <div className="max-w-[1440px] mx-auto px-3 lg:px-5 xl:px-8 flex flex-nowrap items-center justify-center gap-2.5 lg:gap-3 xl:gap-4 min-[1440px]:gap-6 overflow-x-auto no-scrollbar">
            <Link
              href="/"
              onMouseEnter={() => setActiveDropdown(null)}
              className={navLinkStyle(isActivePath('home'))}
            >
              <span>Home</span>
              <span className={underlineStyle(isActivePath('home'))} />
            </Link>

            <Link
              href="/new-arrivals"
              onMouseEnter={() => setActiveDropdown(null)}
              className={navLinkStyle(isActivePath('new-arrivals'))}
            >
              <span>New Arrivals</span>
              <span className={underlineStyle(isActivePath('new-arrivals'))} />
            </Link>

            {/* Ethnic Wear + Subcategories Dropdown */}
            <div className="relative" onMouseEnter={() => setActiveDropdown('ethnic')}>
              <Link
                href="/category/lehengas"
                className={navLinkStyle(isActivePath('ethnic') || activeDropdown === 'ethnic')}
                aria-haspopup="true"
                aria-expanded={activeDropdown === 'ethnic'}
              >
                <span>Ethnic Wear</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-200 ${
                    activeDropdown === 'ethnic' ? 'rotate-180 text-[var(--nav-active)]' : ''
                  }`}
                />
                <span className={underlineStyle(isActivePath('ethnic') || activeDropdown === 'ethnic')} />
              </Link>
            </div>

            {/* Western Wear + Subcategories Dropdown */}
            <div className="relative" onMouseEnter={() => setActiveDropdown('western')}>
              <Link
                href="/category/western-wear"
                className={navLinkStyle(isActivePath('western') || activeDropdown === 'western')}
                aria-haspopup="true"
                aria-expanded={activeDropdown === 'western'}
              >
                <span>Western Wear</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-200 ${
                    activeDropdown === 'western' ? 'rotate-180 text-[var(--nav-active)]' : ''
                  }`}
                />
                <span className={underlineStyle(isActivePath('western') || activeDropdown === 'western')} />
              </Link>
            </div>

            {/* Collections Multi-Column Mega Menu Trigger */}
            <button
              type="button"
              onClick={() =>
                setActiveDropdown((prev) => (prev === 'collections' ? null : 'collections'))
              }
              onMouseEnter={() => setActiveDropdown('collections')}
              aria-haspopup="true"
              aria-expanded={activeDropdown === 'collections'}
              className={navLinkStyle(isActivePath('collections'))}
            >
              <span>Collections</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-200 ${
                  activeDropdown === 'collections' ? 'rotate-180 text-[var(--nav-active)]' : ''
                }`}
              />
              <span className={underlineStyle(isActivePath('collections'))} />
            </button>

            <Link
              href="/festival"
              onMouseEnter={() => setActiveDropdown(null)}
              className={navLinkStyle(isActivePath('festival'))}
            >
              <Sparkles className="w-3 h-3 text-[var(--nav-champagne)] shrink-0" aria-hidden="true" />
              <span>Festival Special</span>
              <span className={underlineStyle(isActivePath('festival'))} />
            </Link>

            {/* Occasions Dropdown */}
            <div className="relative" onMouseEnter={() => setActiveDropdown('occasions')}>
              <Link
                href={occasions[0]?.slug ? `/occasion/${occasions[0].slug}` : '/collections'}
                className={navLinkStyle(isActivePath('occasions'))}
                aria-haspopup="true"
                aria-expanded={activeDropdown === 'occasions'}
              >
                <span>Occasions</span>
                {occasions.length > 0 && (
                  <ChevronDown
                    className={`w-3 h-3 transition-transform duration-200 ${
                      activeDropdown === 'occasions' ? 'rotate-180 text-[var(--nav-active)]' : ''
                    }`}
                  />
                )}
                <span className={underlineStyle(isActivePath('occasions'))} />
              </Link>
            </div>

            <Link
              href="/sale"
              onMouseEnter={() => setActiveDropdown(null)}
              className={`inline-flex items-center px-4 py-1 rounded-full text-[11px] xl:text-[12px] tracking-[0.12em] uppercase font-semibold bg-gradient-to-r from-[#78172F] via-[#941C3C] to-[#78172F] text-[#FFF9F5] border border-[#D9B96E] shadow-[0_2px_8px_rgba(120,23,47,0.22)] hover:brightness-110 hover:-translate-y-[0.5px] hover:shadow-[0_4px_12px_rgba(120,23,47,0.3)] transition-all duration-200 whitespace-nowrap shrink-0 ${
                isActivePath('sale') ? 'ring-2 ring-amber-400/50' : ''
              }`}
            >
              <span>Sale</span>
            </Link>

            <Link
              href="/blogs"
              onMouseEnter={() => setActiveDropdown(null)}
              className={navLinkStyle(isActivePath('blogs'))}
            >
              <span>Journal</span>
              <span className={underlineStyle(isActivePath('blogs'))} />
            </Link>

            <Link
              href="/contact"
              onMouseEnter={() => setActiveDropdown(null)}
              className={navLinkStyle(isActivePath('contact'))}
            >
              <span>Contact Us</span>
              <span className={underlineStyle(isActivePath('contact'))} />
            </Link>
          </div>
        </nav>

        {/* Subcategory Dropdown Panel (Ethnic Wear / Western Wear) */}
        <div
          role="region"
          aria-label="Category Submenu"
          className={`hidden lg:block absolute left-0 right-0 top-full bg-[var(--nav-dropdown-bg)] backdrop-blur-md border-b border-[var(--nav-border-strong)] transition-all duration-250 ease-out ${
            activeDropdown === 'ethnic' || activeDropdown === 'western'
              ? 'opacity-100 visible translate-y-0 shadow-[0_18px_42px_-14px_rgba(120,23,47,0.22)]'
              : 'opacity-0 invisible -translate-y-1.5 pointer-events-none'
          }`}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-7 grid grid-cols-[1fr_220px] gap-10 items-start">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-8">
              {activeDropdownCategoryList.map((cat) => (
                <div key={cat.id}>
                  <Link
                    href={`/category/${cat.slug}`}
                    className="inline-block text-xs tracking-[0.2em] uppercase text-[var(--nav-active-ink)] font-semibold mb-3 hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-text)] transition-colors"
                  >
                    {cat.name}
                  </Link>
                  {cat.subcategories && cat.subcategories.length > 0 ? (
                    <ul className="space-y-1.5 text-sm">
                      {cat.subcategories.map((sub) => (
                        <li key={sub.id}>
                          <Link
                            href={`/category/${cat.slug}?subcategory=${encodeURIComponent(sub.slug)}`}
                            className="text-[var(--nav-text-muted)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] transition-colors font-normal"
                          >
                            {sub.name}
                          </Link>
                        </li>
                      ))}
                      <li className="pt-1">
                        <Link
                          href={`/category/${cat.slug}`}
                          className="text-xs uppercase tracking-[0.16em] text-[var(--nav-text)] underline underline-offset-4 hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)]"
                        >
                          Shop All {cat.name}
                        </Link>
                      </li>
                    </ul>
                  ) : (
                    <p className="text-xs text-[var(--nav-text-muted)] font-normal">
                      <Link href={`/category/${cat.slug}`} className="hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] underline underline-offset-4">
                        Explore {cat.name}
                      </Link>
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="border-l border-[var(--nav-border)] pl-8 space-y-2">
              <span className="text-xs tracking-[0.22em] uppercase text-[var(--nav-active-ink)] block font-semibold">
                Muskan Heritage
              </span>
              <p className="font-serif text-lg text-[var(--nav-text)] leading-snug">
                Handcrafted silhouettes woven with authentic zari &amp; fine silks.
              </p>
              <Link
                href="/collections"
                className="inline-block pt-2 text-xs uppercase tracking-[0.2em] text-[var(--nav-text)] border-b border-[var(--nav-active)] pb-0.5 hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] transition-colors"
              >
                Explore All Edits
              </Link>
            </div>
          </div>
        </div>

        {/* Occasions Dropdown */}
        {occasions.length > 0 && (
          <div
            role="region"
            aria-label="Occasions Submenu"
            className={`hidden lg:block absolute left-0 right-0 top-full bg-[var(--nav-dropdown-bg)] backdrop-blur-md border-b border-[var(--nav-border-strong)] transition-all duration-250 ease-out ${
              activeDropdown === 'occasions'
                ? 'opacity-100 visible translate-y-0 shadow-[0_18px_42px_-14px_rgba(120,23,47,0.22)]'
                : 'opacity-0 invisible -translate-y-1.5 pointer-events-none'
            }`}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-14 py-6 flex flex-wrap items-center justify-center gap-8">
              {occasions.map((occ) => (
                <Link
                  key={occ.id}
                  href={`/occasion/${occ.slug}`}
                  className="text-sm text-[var(--nav-text)] hover:text-[var(--nav-burgundy)] dark:hover:text-[var(--nav-active)] transition-colors tracking-wide"
                >
                  {occ.name}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Collections Multi-Column Mega Menu */}
        <div
          role="region"
          aria-label="Collections Mega Menu"
          onMouseLeave={() => setHoveredTile(null)}
          className={`hidden lg:block absolute left-0 right-0 top-full bg-[var(--nav-dropdown-bg)] backdrop-blur-md border-b border-[var(--nav-border-strong)] transition-all duration-250 ease-out ${
            activeDropdown === 'collections'
              ? 'opacity-100 visible translate-y-0 shadow-[0_20px_48px_-14px_rgba(120,23,47,0.24)]'
              : 'opacity-0 invisible -translate-y-1.5 pointer-events-none'
          }`}
        >
          <div className="max-w-7xl mx-auto grid grid-cols-[1.2fr_1fr_1fr_1.4fr] gap-10 px-4 sm:px-8 lg:px-14 py-8 items-start">
            {/* Column 1: Categories & Top Subcategories */}
            <div>
              <h4 className="text-xs tracking-[0.22em] uppercase text-[var(--nav-active)] font-semibold mb-3.5">
                Categories
              </h4>
              <div className="space-y-2 text-sm">
                {categories.slice(0, 6).map((cat, idx) => (
                  <div key={cat.id}>
                    <Link
                      href={`/category/${cat.slug}`}
                      onMouseEnter={() => setHoveredTile(idx % 3)}
                      className="text-[var(--nav-text)] hover:text-[var(--nav-active)] transition-colors font-medium"
                    >
                      {cat.name}
                    </Link>
                    {cat.subcategories && cat.subcategories.length > 0 && (
                      <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 mt-0.5">
                        {cat.subcategories.slice(0, 3).map((sub) => (
                          <Link
                            key={sub.id}
                            href={`/category/${cat.slug}?subcategory=${encodeURIComponent(sub.slug)}`}
                            className="text-xs text-[var(--nav-text-muted)] hover:text-[var(--nav-active)] transition-colors"
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
                <Link
                  href="/collections"
                  onMouseEnter={() => setHoveredTile(0)}
                  className="inline-block pt-1 text-xs uppercase tracking-[0.18em] text-[var(--nav-text)] underline underline-offset-4 hover:text-[var(--nav-active)]"
                >
                  View All Collections
                </Link>
              </div>
            </div>

            {/* Column 2: Festival Specials */}
            <div>
              <h4 className="text-xs tracking-[0.22em] uppercase text-[var(--nav-active)] font-semibold mb-3.5">
                Festival Edits
              </h4>
              <div className="space-y-2 text-sm">
                {festivals.slice(0, 6).map((fest, idx) => (
                  <Link
                    key={fest.id}
                    href={`/festival/${fest.slug}`}
                    onMouseEnter={() => setHoveredTile((idx + 1) % 3)}
                    className="block text-[var(--nav-text-muted)] hover:text-[var(--nav-active)] transition-colors"
                  >
                    {fest.name}
                  </Link>
                ))}
              </div>
            </div>

            {/* Column 3: Occasions */}
            <div>
              <h4 className="text-xs tracking-[0.22em] uppercase text-[var(--nav-active)] font-semibold mb-3.5">
                Occasions
              </h4>
              <div className="space-y-2 text-sm">
                {occasions.slice(0, 6).map((occ, idx) => (
                  <Link
                    key={occ.id}
                    href={`/occasion/${occ.slug}`}
                    onMouseEnter={() => setHoveredTile((idx + 2) % 3)}
                    className="block text-[var(--nav-text-muted)] hover:text-[var(--nav-active)] transition-colors"
                  >
                    {occ.name}
                  </Link>
                ))}
              </div>
            </div>

            {/* Column 4: 3 Editorial Portrait Tiles */}
            <div className="grid grid-cols-3 gap-3 w-full">
              {megaTiles.map((tile, idx) => {
                const isAnyHovered = hoveredTile !== null;
                const isActive = hoveredTile === idx;
                return (
                  <Link
                    key={idx}
                    href={tile.href}
                    onMouseEnter={() => setHoveredTile(idx)}
                    className={`relative aspect-[3/4] overflow-hidden bg-[#1e1c18] border border-[var(--nav-border)] transition-all duration-300 block group ${
                      isAnyHovered && !isActive ? 'saturate-[0.65] brightness-90' : ''
                    } ${isActive ? '-translate-y-1 border-[var(--nav-active)]' : ''}`}
                  >
                    <Image
                      src={tile.image}
                      alt={tile.label}
                      fill
                      unoptimized={(tile.image || '').startsWith('/uploads')}
                      className="object-cover object-top transition-transform duration-700 group-hover:scale-105"
                      sizes="180px"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <span className="absolute bottom-2.5 left-2 right-2 text-center text-[#FFFFFF] text-xs tracking-[0.2em] uppercase">
                      {tile.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Out Drawer */}
      <MobileDrawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        categories={categories}
        festivals={festivals}
        occasions={occasions}
      />
    </>
  );
}
