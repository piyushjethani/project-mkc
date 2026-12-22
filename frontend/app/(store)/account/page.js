'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronRight,
  Heart,
  LogOut,
  MapPin,
  Package,
  Settings,
  User,
} from 'lucide-react';
import { useCustomerStore } from '@/store/customerStore';
import { useAuthStore } from '@/store/authStore';
import { useWishlistStore } from '@/store/wishlistStore';
import { resolveMediaUrl } from '@/components/account/accountUtils';
import ProfileSection from '@/components/account/ProfileSection';
import OrdersSection from '@/components/account/OrdersSection';
import AddressesSection from '@/components/account/AddressesSection';
import WishlistSection from '@/components/account/WishlistSection';
import SettingsSection from '@/components/account/SettingsSection';
import { toast } from 'sonner';

const NAV_ITEMS = [
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'orders', label: 'My Orders', icon: Package },
  { id: 'wishlist', label: 'My Wishlist', icon: Heart },
  { id: 'addresses', label: 'My Addresses', icon: MapPin },
  { id: 'settings', label: 'Account Settings', icon: Settings },
];

function AccountDashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');

  const [activeTab, setActiveTab] = useState(
    NAV_ITEMS.some((i) => i.id === tabParam) ? tabParam : 'profile'
  );

  const customer = useCustomerStore((state) => state.customer);
  const isAuthenticated = useCustomerStore((state) => state.isAuthenticated);
  const initialized = useCustomerStore((state) => state.initialized);
  const customerLoading = useCustomerStore((state) => state.loading);
  const hydrateSession = useCustomerStore((state) => state.hydrateSession);
  const authInitialized = useAuthStore((state) => state.initialized);
  const authLoading = useAuthStore((state) => state.loading);
  const authAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const updateCustomerState = useCustomerStore((state) => state.updateCustomerState);
  const setOrders = useCustomerStore((state) => state.setOrders);
  const logout = useCustomerStore((state) => state.logout);
  const wishlistCount = useWishlistStore((state) => state.items.length);
  const linkAttemptedRef = useRef(false);

  useEffect(() => {
    if (tabParam && NAV_ITEMS.some((i) => i.id === tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    if (!authInitialized || authLoading) return;
    if (!initialized) {
      hydrateSession();
      return;
    }
    if (customerLoading) return;
    if (isAuthenticated) {
      linkAttemptedRef.current = false;
      return;
    }
    if (authAuthenticated && !isAuthenticated) {
      if (!linkAttemptedRef.current) {
        linkAttemptedRef.current = true;
        hydrateSession();
      } else {
        Promise.allSettled([logout(), useAuthStore.getState().logout()]).finally(() => {
          router.replace('/login?redirect=/account');
        });
      }
      return;
    }
    if (!isAuthenticated && !authAuthenticated) {
      router.replace('/login?redirect=/account');
    }
  }, [
    authInitialized,
    authLoading,
    authAuthenticated,
    initialized,
    isAuthenticated,
    customerLoading,
    hydrateSession,
    logout,
    router,
  ]);

  const selectTab = (id) => {
    setActiveTab(id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', id);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleLogout = async () => {
    await Promise.allSettled([logout(), useAuthStore.getState().logout()]);
    toast.success('Signed out successfully');
    router.push('/');
  };

  // Loading Skeleton while hydrating auth
  if (!initialized || !isAuthenticated || !customer) {
    return (
      <div className="min-h-screen bg-[#FFFFFF] dark:bg-[var(--bg2)] py-10 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto space-y-6">
          <div className="h-10 w-56 rounded-lg bg-[var(--line)]/60 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-3 h-80 rounded-xl bg-[var(--surface)] border border-[var(--line)] animate-pulse" />
            <div className="lg:col-span-9 h-96 rounded-xl bg-[var(--surface)] border border-[var(--line)] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  const avatarSrc = resolveMediaUrl(customer.profilePhoto);
  const initials = (customer.name || 'MC')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const activeLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'My Profile';

  return (
    <div className="min-h-screen bg-[#FFFFFF] dark:bg-[var(--bg2)] py-6 sm:py-10 transition-colors duration-300">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mb-5">
          <Link href="/" className="hover:text-[var(--text-primary)] transition-colors">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 opacity-60" />
          <button
            type="button"
            onClick={() => selectTab('profile')}
            className="hover:text-[var(--text-primary)] transition-colors"
          >
            My Account
          </button>
          <ChevronRight className="w-3.5 h-3.5 opacity-60" />
          <span className="font-semibold text-[var(--text-heading)]">{activeLabel}</span>
        </nav>

        {/* Mobile Horizontal Tabs */}
        <div className="lg:hidden mb-6 -mx-4 px-4 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-2 min-w-max pb-1">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectTab(id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs font-medium transition-all ${
                    active
                      ? 'bg-[#FDF2F8] text-[#C2185B] border-[#FBCFE8] dark:bg-[#C2185B]/20 dark:text-[#F48FB1] dark:border-[#C2185B]/40 shadow-sm'
                      : 'bg-[var(--surface)] text-[var(--ink)]/80 border-[var(--line)] hover:border-[var(--ink)]/40'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                  {id === 'wishlist' && wishlistCount > 0 && (
                    <span
                      className={`ml-0.5 text-xs px-1.5 rounded-full ${
                        active
                          ? 'bg-[#C2185B]/15 text-[#C2185B] dark:text-[#F48FB1]'
                          : 'bg-[var(--bg2)] text-[var(--text-primary)]'
                      }`}
                    >
                      {wishlistCount}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-rose-200 bg-[var(--surface)] text-xs font-medium text-rose-700"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Desktop Split Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-32 rounded-xl border border-[var(--line)] bg-[var(--surface)] overflow-hidden shadow-[0_1px_3px_rgba(17,17,17,0.03)]">
            {/* Compact Patron Summary (Soft Blush Pink #FDF2F5 + Rose Border #F3DCE3) */}
            <div className="flex items-center gap-3 px-4 py-4 bg-[#FDF2F5] dark:bg-[#23181C] border-b border-[#F3DCE3] dark:border-[var(--line)]">
              <div className="w-11 h-11 rounded-full overflow-hidden border border-[#F3DCE3] dark:border-[var(--line)] bg-[#FFFFFF] dark:bg-[var(--surface)] flex items-center justify-center text-sm font-serif text-[#1F1619] dark:text-[var(--text-primary)] shrink-0 shadow-xs">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={customer.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1F1619] dark:text-[var(--text-heading)] truncate">{customer.name}</p>
                <p className="text-xs text-[#8C4A5E] dark:text-[#D99BB0] truncate">
                  {customer.email || `+91 ${customer.phone}`}
                </p>
              </div>
            </div>

            <nav className="p-3 space-y-1">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => selectTab(id)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-medium transition-all ${
                      active
                        ? 'bg-[#FDF2F8] text-[#C2185B] font-semibold dark:bg-[#C2185B]/15 dark:text-[#F48FB1]'
                        : 'text-[var(--ink)]/80 hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${active ? 'text-[#C2185B] dark:text-[#F48FB1]' : ''}`} />
                      <span>{label}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {id === 'wishlist' && wishlistCount > 0 && (
                        <span
                          className={`text-xs px-1.5 py-0.5 rounded-full ${
                            active
                              ? 'bg-[#C2185B]/15 text-[#C2185B] dark:text-[#F48FB1]'
                              : 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                          }`}
                        >
                          {wishlistCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              <div className="pt-2 mt-2 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg text-xs font-medium text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </nav>
          </aside>

          {/* Right Content Area */}
          <main className="lg:col-span-9 min-w-0">
            {activeTab === 'profile' && (
              <ProfileSection
                customer={customer}
                onCustomerUpdated={(updated) => updateCustomerState(updated)}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersSection
                customer={customer}
                onOrdersSynced={(list) => setOrders(list)}
              />
            )}

            {activeTab === 'addresses' && (
              <AddressesSection
                customer={customer}
                onDefaultAddressSync={() => hydrateSession()}
              />
            )}

            {activeTab === 'wishlist' && <WishlistSection />}

            {activeTab === 'settings' && (
              <SettingsSection
                customer={customer}
                onCustomerUpdated={(updated) => updateCustomerState(updated)}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

export default function CustomerAccountPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FFFFFF] dark:bg-[var(--bg2)] py-12 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto h-96 rounded-xl bg-[var(--surface)] border border-[var(--line)] animate-pulse" />
        </div>
      }
    >
      <AccountDashboardContent />
    </Suspense>
  );
}
