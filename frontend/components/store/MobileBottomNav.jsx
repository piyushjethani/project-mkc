'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Sparkles, LayoutGrid, Heart, User } from 'lucide-react';
import { useWishlistStore } from '@/store/wishlistStore';
import { useAuthStore } from '@/store/authStore';
import { useCustomerStore } from '@/store/customerStore';

export default function MobileBottomNav() {
  const pathname = usePathname();
  const wishlistCount = useWishlistStore((state) => state.getTotalItems());
  const isSupabaseAuth = useAuthStore((state) => state.isAuthenticated);
  const authInitialized = useAuthStore((state) => state.initialized);
  const isCustomerAuth = useCustomerStore((state) => state.isAuthenticated);
  const customer = useCustomerStore((state) => state.customer);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const isSignedIn = hydrated && authInitialized && (isSupabaseAuth || isCustomerAuth);

  const navItems = [
    { label: 'Home', href: '/', icon: Home },
    { label: 'Shop', href: '/new-arrivals', icon: Sparkles },
    { label: 'Collections', href: '/collections', icon: LayoutGrid },
    { label: 'Wishlist', href: '/wishlist', icon: Heart, count: wishlistCount },
    {
      label: isSignedIn ? 'Account' : 'Login',
      href: isSignedIn ? '/account' : '/login',
      title: isSignedIn ? `${customer?.name || 'My'} Profile` : 'Guest User — Login',
      icon: User,
    },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--nav-bg)] border-t border-[var(--nav-border)] shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:hidden transition-colors duration-300">
      <nav className="grid grid-cols-5 items-center h-14 w-full max-w-md mx-auto px-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.label}
              href={item.href}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center relative py-1 px-0.5 min-w-0 transition-colors ${
                isActive ? 'text-[var(--nav-active-ink)]' : 'text-[var(--nav-text-muted)] hover:text-[var(--nav-text)]'
              }`}
            >
              <div className="relative">
                <Icon className={`w-[18px] h-[18px] ${isActive ? 'stroke-[1.9px]' : 'stroke-[1.4px]'}`} />
                {hydrated && item.count > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-[#b08d4f] text-white text-[9px] font-semibold min-w-[15px] h-[15px] px-0.5 rounded-full flex items-center justify-center leading-none">
                    {item.count}
                  </span>
                )}
              </div>
              <span className="text-[9.5px] min-[375px]:text-[10px] uppercase tracking-[0.04em] mt-1 font-medium truncate max-w-full">
                {item.label}
              </span>
              {isActive && (
                <div className="absolute top-0 w-6 h-[1.5px] bg-[#b08d4f]" />
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
