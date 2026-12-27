'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  Boxes,
  Layers,
  Image as ImageIcon,
  ShoppingCart,
  Users,
  MessageSquare,
  Tag,
  Flag,
  Video,
  Settings,
  LogOut,
  ExternalLink,
  Menu,
  X,
  ChevronRight,
  Shield,
  Sparkles,
  Star,
  Award,
  Film,
  Sun,
  Moon,
  FileText,
  BookOpen,
  Info,
  ChevronDown,
  Truck,
  BarChart3,
  Search,
  Bell,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  IndianRupee,
  AlertTriangle,
  Check,
  CheckCheck,
} from 'lucide-react';
import { io } from 'socket.io-client';
import { getMe, logout } from '@/services/auth.service';
import {
  getDashboardStats,
  getAdminLowStockNotifications,
  getAdminReviews,
  markAdminLowStockRead,
  markAllAdminLowStockRead,
} from '@/services/admin.service';
import { getApiAccessToken } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { useCustomerStore } from '@/store/customerStore';
import { useThemeStore, THEME_META } from '@/store/themeStore';
import { toast } from 'sonner';

const NAV_SECTIONS = [
  {
    title: 'OVERVIEW',
    items: [
      { label: 'Dashboard', href: '/admin/secure-panel-19x08/dashboard', icon: LayoutDashboard },
      { label: 'Sales Analytics', href: '/admin/secure-panel-19x08/dashboard/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'CATALOG',
    items: [
      { label: 'Products', href: '/admin/secure-panel-19x08/dashboard/products', icon: Package },
      { label: 'Inventory', href: '/admin/secure-panel-19x08/dashboard/inventory', icon: Boxes },
      { label: 'Categories', href: '/admin/secure-panel-19x08/dashboard/categories', icon: Layers },
      { label: 'Media Library', href: '/admin/secure-panel-19x08/dashboard/media', icon: ImageIcon },
    ],
  },
  {
    title: 'SALES',
    items: [
      { label: 'Orders', href: '/admin/secure-panel-19x08/dashboard/orders', icon: ShoppingCart },
      { label: 'Shipping Management', href: '/admin/secure-panel-19x08/dashboard/shipping', icon: Truck },
      { label: 'Delivery Charges', href: '/admin/secure-panel-19x08/dashboard/delivery-charges', icon: IndianRupee },
      { label: 'Customers', href: '/admin/secure-panel-19x08/dashboard/customers', icon: Users },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { label: 'Users & Roles', href: '/admin/secure-panel-19x08/dashboard/users', icon: Shield },
      { label: 'Enquiries', href: '/admin/secure-panel-19x08/dashboard/enquiries', icon: MessageSquare },
    ],
  },
  {
    title: 'STOREFRONT & CMS',
    items: [
      { label: 'Homepage Management', href: '/admin/secure-panel-19x08/dashboard/homepage', icon: Sparkles },
      { label: 'Coupons', href: '/admin/secure-panel-19x08/dashboard/coupons', icon: Tag },
      { label: 'In-App Bell Alerts', href: '/admin/secure-panel-19x08/dashboard/notifications', icon: Bell },
      {
        label: 'Notification Management',
        href: '/admin/secure-panel-19x08/dashboard/customer-notifications',
        icon: MessageSquare,
        children: [
          { label: 'Notification Overview', href: '/admin/secure-panel-19x08/dashboard/customer-notifications' },
          { label: 'Notification Settings', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/settings' },
          { label: 'Automatic Notifications', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/automatic' },
          { label: 'Manual Campaigns', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/campaigns' },
          { label: 'Customer Management', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/customers' },
          { label: 'Notification History', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/history' },
          { label: 'Analytics & Reports', href: '/admin/secure-panel-19x08/dashboard/customer-notifications/analytics' },
        ],
      },
      { label: 'Festivals & Occasions', href: '/admin/secure-panel-19x08/dashboard/festivals', icon: Sparkles },
      { label: 'Banners', href: '/admin/secure-panel-19x08/dashboard/banners', icon: Flag },
      { label: 'In MC (Icons)', href: '/admin/secure-panel-19x08/dashboard/celebrity-looks', icon: Award },
      { label: 'Upcoming Video', href: '/admin/secure-panel-19x08/dashboard/upcoming', icon: Film },
      { label: 'Videos', href: '/admin/secure-panel-19x08/dashboard/videos', icon: Video },
      { label: 'Reviews', href: '/admin/secure-panel-19x08/dashboard/reviews', icon: Star },
      { label: 'Blog Management', href: '/admin/secure-panel-19x08/dashboard/blogs', icon: BookOpen },
      {
        label: 'About Us Management',
        href: '/admin/secure-panel-19x08/dashboard/about',
        icon: Info,
        children: [
          { label: 'About Us Overview', href: '/admin/secure-panel-19x08/dashboard/about' },
          { label: 'Manage Sections', href: '/admin/secure-panel-19x08/dashboard/about/sections' },
          { label: 'Founder & Brand Story', href: '/admin/secure-panel-19x08/dashboard/about/founder' },
          { label: 'Our Journey', href: '/admin/secure-panel-19x08/dashboard/about/journey' },
          { label: 'Brand Pillars', href: '/admin/secure-panel-19x08/dashboard/about/pillars' },
          { label: 'Image & Video Gallery', href: '/admin/secure-panel-19x08/dashboard/about/gallery' },
          { label: 'Brand Values', href: '/admin/secure-panel-19x08/dashboard/about/values' },
          { label: 'SEO Settings', href: '/admin/secure-panel-19x08/dashboard/about/seo' },
        ],
      },
      { label: 'Invoices', href: '/admin/secure-panel-19x08/dashboard/invoice-settings', icon: FileText },
      { label: 'Settings', href: '/admin/secure-panel-19x08/dashboard/settings', icon: Settings },
    ],
  },
];

const BREADCRUMB_MAP = {
  dashboard: 'Dashboard',
  analytics: 'Sales Analytics',
  products: 'Products',
  inventory: 'Inventory',
  categories: 'Categories',
  media: 'Media Library',
  orders: 'Orders',
  shipping: 'Shipping Management',
  'delivery-charges': 'Delivery Charges',
  customers: 'Customers',
  users: 'Users & Roles',
  enquiries: 'Enquiries',
  homepage: 'Homepage Management',
  coupons: 'Coupons',
  notifications: 'In-App Bell Alerts',
  'customer-notifications': 'Notification Management',
  festivals: 'Festivals & Occasions',
  banners: 'Banners',
  'celebrity-looks': 'In MC (Icons)',
  upcoming: 'Upcoming Video',
  videos: 'Videos',
  reviews: 'Reviews',
  blogs: 'Blog Management',
  about: 'About Us Management',
  'invoice-settings': 'Invoices',
  settings: 'Settings',
};

export default function AdminDashboardLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchInputRef = useRef(null);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openMenus, setOpenMenus] = useState(() => ({
    '/admin/secure-panel-19x08/dashboard/about': pathname.startsWith('/admin/secure-panel-19x08/dashboard/about'),
    '/admin/secure-panel-19x08/dashboard/customer-notifications': pathname.startsWith('/admin/secure-panel-19x08/dashboard/customer-notifications'),
  }));
  const [globalSearch, setGlobalSearch] = useState('');
  const [adminUser, setAdminUser] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState({
    count: 0,
    orders: [],
    enquiries: [],
  });
  const [lowStockAlerts, setLowStockAlerts] = useState([]);
  const [lowStockUnreadCount, setLowStockUnreadCount] = useState(0);
  const [newReviewCount, setNewReviewCount] = useState(0);

  const theme = useThemeStore((state) => state.theme);
  const mountedTheme = useThemeStore((state) => state.mounted);
  const initTheme = useThemeStore((state) => state.initTheme);
  const toggleTheme = useThemeStore((state) => state.toggleTheme);

  const authLogout = useAuthStore((state) => state.logout);

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  // Keyboard shortcut Cmd/Ctrl + K to focus global search
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setNotifOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const onMouseDown = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  // Client defense-in-depth: verify active admin session + fetch profile & live notification feed
  useEffect(() => {
    let active = true;
    async function verifyAdminSession() {
      try {
        const meRes = await getMe();
        if (!active) return;
        const userPayload = meRes?.data || meRes?.user || meRes;
        if (userPayload && typeof userPayload === 'object') {
          setAdminUser(userPayload);
        }

        try {
          const [statsRes, lowStockRes, reviewsRes] = await Promise.all([
            getDashboardStats(),
            getAdminLowStockNotifications({ limit: 20 }).catch(() => null),
            getAdminReviews({ status: 'NEW', limit: 1 }).catch(() => null),
          ]);
          if (!active) return;
          const recentOrders = statsRes?.recentOrders || [];
          const recentEnquiries = statsRes?.recentEnquiries || [];
          const pendingOrders = recentOrders.filter((o) =>
            ['NEW', 'CONFIRMED', 'PROCESSING'].includes(o.status)
          );
          const count = pendingOrders.length + recentEnquiries.length;
          setNotifications({
            count,
            orders: recentOrders.slice(0, 4),
            enquiries: recentEnquiries.slice(0, 3),
          });
          if (lowStockRes?.data) {
            setLowStockAlerts(lowStockRes.data.items || []);
            setLowStockUnreadCount(Number(lowStockRes.data.unreadCount || 0));
          }
          if (reviewsRes?.data?.summary) {
            setNewReviewCount(Number(reviewsRes.data.summary.newCount || 0));
          }
        } catch { }
      } catch (err) {
        if (!active) return;
        if (err?.status === 401) {
          await logout().catch(() => { });
          router.replace(`/admin/secure-panel-19x08/login?redirect=${encodeURIComponent(pathname || '/admin/secure-panel-19x08/dashboard')}`);
        } else if (err?.status === 403) {
          router.replace('/unauthorized');
        }
      }
    }
    verifyAdminSession();
    return () => {
      active = false;
    };
  }, [pathname, router]);

  // Real-time low-stock alerts via Socket.IO + 30s fallback polling (no page refresh needed)
  useEffect(() => {
    let active = true;
    const refreshLowStock = async () => {
      try {
        const res = await getAdminLowStockNotifications({ limit: 20 });
        if (!active || !res?.data) return;
        setLowStockAlerts(res.data.items || []);
        setLowStockUnreadCount(Number(res.data.unreadCount || 0));
      } catch { }
    };

    const socketOrigin = (
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
    ).replace(/\/api\/?$/, '');

    const token = getApiAccessToken();
    const socket = io(socketOrigin, {
      path: '/socket.io',
      withCredentials: true,
      ...(token ? { auth: { token } } : {}),
      transports: ['websocket', 'polling'],
    });

    socket.on('admin:low-stock', (alertItem) => {
      if (!active || !alertItem?.id) return;
      setLowStockAlerts((prev) => {
        const filtered = prev.filter((item) => item.id !== alertItem.id);
        return [alertItem, ...filtered].slice(0, 20);
      });
      toast.warning(`Low Stock Alert: ${alertItem.productName} (${alertItem.sku}) — ${alertItem.stockQuantity} left`);
    });

    socket.on('admin:low-stock-count', (payload) => {
      if (!active) return;
      if (typeof payload?.unreadCount === 'number') {
        setLowStockUnreadCount(payload.unreadCount);
      }
    });

    socket.on('admin:new-review', (rev) => {
      if (!active || !rev?.id) return;
      setNewReviewCount((c) => c + 1);
      toast.info(`New Customer Review (${rev.rating}★): ${rev.productName} by ${rev.customerName}`);
    });

    const intervalId = setInterval(refreshLowStock, 30000);

    return () => {
      active = false;
      clearInterval(intervalId);
      socket.disconnect();
    };
  }, []);

  const handleMarkLowStockRead = async (e, id) => {
    if (e) e.stopPropagation();
    try {
      const res = await markAdminLowStockRead(id);
      setLowStockAlerts((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
      if (typeof res?.data?.unreadCount === 'number') {
        setLowStockUnreadCount(res.data.unreadCount);
      } else {
        setLowStockUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch { }
  };

  const handleMarkAllLowStockRead = async () => {
    try {
      await markAllAdminLowStockRead();
      setLowStockAlerts((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setLowStockUnreadCount(0);
      toast.success('All low-stock alerts marked as read');
    } catch (err) {
      toast.error(err?.message || 'Failed to mark alerts as read');
    }
  };

  const handleLowStockClick = async (item) => {
    if (!item.isRead) {
      await handleMarkLowStockRead(null, item.id);
    }
    setNotifOpen(false);
    router.push(item.targetUrl || `/admin/secure-panel-19x08/dashboard/inventory?search=${encodeURIComponent(item.sku)}`);
  };

  const handleThemeToggle = () => {
    const nextTheme = toggleTheme();
    toast.success(`Theme: ${THEME_META[nextTheme]?.label || nextTheme}`);
  };

  const handleLogout = async () => {
    try {
      await Promise.allSettled([logout(), authLogout(), useCustomerStore.getState().logout()]);
      toast.success('Logged out successfully');
      router.replace('/admin/secure-panel-19x08/login');
    } catch (err) {
      console.error('Logout error:', err);
      router.replace('/admin/secure-panel-19x08/login');
    }
  };

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault();
    const q = globalSearch.trim();
    if (!q) return;
    if (/^MC-/i.test(q)) {
      router.push(`/admin/secure-panel-19x08/dashboard/orders?search=${encodeURIComponent(q)}`);
    } else {
      router.push(`/admin/secure-panel-19x08/dashboard/products?search=${encodeURIComponent(q)}`);
    }
  };

  const displayName = adminUser?.fullName || adminUser?.name || 'Piyush Jethani';
  const rawRole = adminUser?.role || 'SUPER_ADMIN';
  const displayRole = rawRole
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  const initials = displayName
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const segment = pathname.split('/')[4] || 'dashboard';
  const currentCrumb = BREADCRUMB_MAP[segment] || segment.replace(/-/g, ' ');

  return (
    <div className="mc-admin-shell min-h-screen bg-[var(--adm-bg)] text-[var(--adm-text)] flex flex-col lg:flex-row transition-colors duration-300">
      {/* Mobile / Tablet Top Header */}
      <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-[var(--adm-sidebar-bg)] border-b border-[var(--adm-border)] sticky top-0 z-30 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="p-2 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] text-[var(--adm-text)] hover:border-[var(--adm-gold)] transition-colors"
            aria-label="Open sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Link href="/admin/secure-panel-19x08/dashboard" className="flex items-center gap-2 min-w-0">
            <div className="relative w-8 h-8 rounded-full bg-[#FFFDF9] border border-[var(--adm-gold)] p-0.5 overflow-hidden shrink-0 flex items-center justify-center">
              <Image src="/logo/muskan-logo.webp" alt="Muskan Collection Logo" width={900} height={747} className="w-full h-full object-contain" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-serif font-bold text-sm mc-brand-title tracking-wider">MUSKAN</span>
              <span className="text-[9px] tracking-[0.2em] text-[var(--adm-text-muted)] uppercase mt-0.5">
                COLLECTION
              </span>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleThemeToggle}
            aria-label={mountedTheme && theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1 p-0.5 rounded-full border border-[var(--adm-border)] bg-[var(--adm-card-bg)] transition-colors"
          >
            <span
              className={`w-6 h-6 rounded-full grid place-items-center transition-all ${mountedTheme && theme === 'dark'
                ? 'bg-[var(--adm-gold)] text-[#151515]'
                : 'text-[var(--adm-text-muted)]'
                }`}
            >
              <Moon className="w-3.5 h-3.5" />
            </span>
            <span
              className={`w-6 h-6 rounded-full grid place-items-center transition-all ${!mountedTheme || theme === 'light'
                ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)]'
                : 'text-[var(--adm-text-muted)]'
                }`}
            >
              <Sun className="w-3.5 h-3.5" />
            </span>
          </button>

          <Link
            href="/admin/secure-panel-19x08/dashboard/products/new"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold shadow-xs transition-colors"
            title="Add New Product"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden min-[420px]:inline">Add</span>
          </Link>
        </div>
      </header>

      {/* Sidebar Overlay (Mobile/Tablet) */}
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 lg:hidden"
        />
      )}

      {/* Fixed / Collapsible Left Sidebar */}
      <aside
        data-testid="admin-sidebar"
        className={`fixed inset-y-0 left-0 z-50 bg-[var(--adm-sidebar-bg)] border-r border-[var(--adm-border)] flex flex-col transition-all duration-300 ease-in-out lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen shrink-0 ${sidebarCollapsed ? 'lg:w-20 w-64' : 'w-64'
          } ${mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Sidebar Header: Existing Brand Logo & Collapse Button */}
        <div
          className={`h-16 px-4 border-b border-[var(--adm-border)] flex items-center ${sidebarCollapsed ? 'lg:justify-center justify-between' : 'justify-between'
            }`}
        >
          <Link
            href="/admin/secure-panel-19x08/dashboard"
            className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'lg:justify-center' : ''}`}
            title="Muskan Collection Admin"
          >
            <div className="relative w-10 h-10 rounded-full bg-[#FFFDF9] border border-[var(--adm-gold)] p-1 overflow-hidden flex-shrink-0 shadow-xs flex items-center justify-center">
              <Image
                src="/logo/muskan-logo.webp"
                alt="Muskan Collection Logo"
                width={900}
                height={747}
                className="w-full h-full object-contain"
                priority
              />
            </div>
            {!sidebarCollapsed && (
              <div className="flex flex-col text-left leading-none min-w-0">
                <span className="font-serif text-[17px] font-bold mc-brand-title tracking-[0.14em] truncate">
                  MUSKAN
                </span>
                <span className="text-[10px] tracking-[0.22em] text-[var(--adm-text-muted)] font-medium mt-1 truncate">
                  COLLECTION
                </span>
              </div>
            )}
          </Link>

          {/* Desktop Collapse Button */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            className="hidden lg:grid w-7 h-7 place-items-center rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] transition-colors shrink-0"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>

          {/* Mobile Drawer Close */}
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Grouped Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_SECTIONS.map((section) => (
            <div key={section.title} className="space-y-1">
              {!sidebarCollapsed && (
                <p className="px-3 pb-1 text-[10px] font-semibold tracking-[0.16em] uppercase text-[var(--adm-text-muted)]">
                  {section.title}
                </p>
              )}

              {section.items.map((item) => {
                const Icon = item.icon;
                const hasChildren = Array.isArray(item.children) && item.children.length > 0;
                const isActive =
                  item.href === '/admin/secure-panel-19x08/dashboard'
                    ? pathname === '/admin/secure-panel-19x08/dashboard'
                    : pathname.startsWith(item.href);

                if (hasChildren) {
                  const isMenuOpen = Boolean(openMenus[item.href] || isActive);
                  return (
                    <div key={item.href} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (sidebarCollapsed) setSidebarCollapsed(false);
                          setOpenMenus((prev) => ({ ...prev, [item.href]: !isMenuOpen }));
                        }}
                        title={item.label}
                        className={`relative w-full flex items-center ${sidebarCollapsed ? 'lg:justify-center px-2.5' : 'justify-between px-3'
                          } py-2 rounded-xl text-[13px] transition-all duration-200 ${isActive
                            ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] font-semibold'
                            : 'text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] font-medium'
                          }`}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--adm-gold)]"
                          />
                        )}
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--adm-gold-ink)]' : 'text-[var(--adm-text-muted)]'
                              }`}
                          />
                          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                        </div>
                        {!sidebarCollapsed && (
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[var(--adm-text-muted)] transition-transform ${isMenuOpen ? 'rotate-180' : ''
                              }`}
                          />
                        )}
                      </button>

                      {isMenuOpen && !sidebarCollapsed && (
                        <div className="pl-7 pr-1 py-1 space-y-0.5">
                          {item.children.map((sub) => {
                            const subActive = pathname === sub.href;
                            return (
                              <Link
                                key={sub.href}
                                href={sub.href}
                                onClick={() => setMobileSidebarOpen(false)}
                                className={`block px-3 py-1.5 rounded-lg text-xs transition-colors ${subActive
                                  ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] font-semibold'
                                  : 'text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)]'
                                  }`}
                              >
                                {sub.label}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileSidebarOpen(false)}
                    title={item.label}
                    className={`relative flex items-center ${sidebarCollapsed ? 'lg:justify-center px-2.5' : 'justify-between px-3'
                      } py-2 rounded-xl text-[13px] transition-all duration-200 ${isActive
                        ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] font-semibold shadow-[inset_0_0_0_1px_rgba(201,163,74,0.2)]'
                        : 'text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] font-medium'
                      }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--adm-gold)]"
                      />
                    )}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-[var(--adm-gold-ink)]' : 'text-[var(--adm-text-muted)]'
                          }`}
                      />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </div>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Admin Profile Card + Settings + Logout */}
        <div className="p-3 border-t border-[var(--adm-border)] space-y-2 bg-[var(--adm-sidebar-bg)]">
          <div
            className={`rounded-2xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] p-2.5 flex items-center ${sidebarCollapsed ? 'lg:justify-center' : 'justify-between gap-2'
              } shadow-xs`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[var(--adm-active-bg)] border border-[var(--adm-gold)] text-[var(--adm-gold-ink)] flex items-center justify-center font-serif text-xs font-bold shrink-0">
                {initials}
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--adm-text)] truncate leading-tight">
                    {displayName}
                  </p>
                  <p className="text-[11px] text-[var(--adm-text-muted)] truncate mt-0.5 leading-none">
                    {displayRole}
                  </p>
                </div>
              )}
            </div>

            {!sidebarCollapsed && (
              <Link
                href="/admin/secure-panel-19x08/dashboard/settings"
                className="p-1.5 rounded-lg text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] transition-colors shrink-0"
                title="Admin Settings"
                aria-label="Admin Settings"
              >
                <Settings className="w-4 h-4" />
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            className={`w-full flex items-center ${sidebarCollapsed ? 'lg:justify-center' : 'justify-start px-3'
              } gap-2 py-2 rounded-xl text-xs font-medium text-[var(--adm-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Workspace Container */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Top Navigation Bar */}
        <header
          data-testid="admin-topbar"
          className="hidden lg:flex items-center justify-between h-16 px-6 xl:px-8 bg-[var(--adm-sidebar-bg)] border-b border-[var(--adm-border)] sticky top-0 z-20 gap-4 transition-colors duration-300"
        >
          {/* Left: Breadcrumbs */}
          <div className="flex items-center gap-2 text-xs font-medium shrink-0">
            <Link
              href="/admin/secure-panel-19x08/dashboard"
              className="text-[var(--adm-text-muted)] hover:text-[var(--adm-text)] transition-colors"
            >
              Muskan Admin
            </Link>
            <span className="text-[var(--adm-text-muted)] opacity-60">/</span>
            <span className="text-[var(--adm-text)] font-semibold capitalize">{currentCrumb}</span>
          </div>

          {/* Center: Global Search Input + Shortcut */}
          <form
            onSubmit={handleGlobalSearchSubmit}
            className="flex-1 max-w-md mx-auto flex items-center gap-2 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] px-3 py-1.5 focus-within:border-[var(--adm-gold)] focus-within:ring-2 focus-within:ring-amber-500/20 transition-all shadow-xs"
          >
            <Search className="w-4 h-4 text-[var(--adm-text-muted)] shrink-0" />
            <input
              ref={searchInputRef}
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search products, SKU, categories, or orders..."
              aria-label="Global admin search"
              className="mc-admin-search-input w-full text-xs text-[var(--adm-text)] placeholder:text-[var(--adm-text-muted)] focus:outline-none"
            />
            <kbd className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--adm-card-alt)] border border-[var(--adm-border)] text-[10px] font-mono text-[var(--adm-text-muted)] shrink-0">
              ⌘K
            </kbd>
          </form>

          {/* Right: Theme Pill + Store Preview + Notification + Add Product + Profile */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Dual Moon/Sun Theme Pill */}
            <button
              type="button"
              data-testid="admin-theme-toggle-btn"
              onClick={handleThemeToggle}
              aria-label={mountedTheme && theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={mountedTheme && theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center gap-1 p-0.5 rounded-full border border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)] transition-all shadow-xs"
            >
              <span
                className={`w-6 h-6 rounded-full grid place-items-center transition-all ${mountedTheme && theme === 'dark'
                  ? 'bg-[var(--adm-gold)] text-[#151515]'
                  : 'text-[var(--adm-text-muted)]'
                  }`}
              >
                <Moon className="w-3.5 h-3.5" />
              </span>
              <span
                className={`w-6 h-6 rounded-full grid place-items-center transition-all ${!mountedTheme || theme === 'light'
                  ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)]'
                  : 'text-[var(--adm-text-muted)]'
                  }`}
              >
                <Sun className="w-3.5 h-3.5" />
              </span>
            </button>

            {/* Preview Live Storefront */}
            <Link
              href="/"
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)] text-xs font-medium text-[var(--adm-text)] transition-all shadow-xs"
            >
              <span>Preview Live Storefront</span>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--adm-gold-ink)]" />
            </Link>

            {/* Notifications Dropdown */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                data-testid="admin-notification-bell"
                onClick={() => setNotifOpen((prev) => !prev)}
                className={`relative w-9 h-9 grid place-items-center rounded-xl border transition-colors shadow-xs ${
                  lowStockUnreadCount > 0
                    ? 'border-rose-500 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-500/80'
                    : 'border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)] text-[var(--adm-text)]'
                }`}
                aria-label="View notifications"
                title={
                  lowStockUnreadCount > 0
                    ? `${lowStockUnreadCount} unread low-stock alert(s)`
                    : 'Notifications'
                }
              >
                <Bell className={`w-4 h-4 ${lowStockUnreadCount > 0 ? 'text-rose-600 dark:text-rose-400' : ''}`} />
                {(lowStockUnreadCount > 0 || notifications.count > 0) && (
                  <span
                    data-testid="admin-notification-badge"
                    className={`absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold grid place-items-center leading-none ${
                      lowStockUnreadCount > 0
                        ? 'bg-rose-600 text-white'
                        : 'bg-[var(--adm-gold)] text-white dark:text-[#151515]'
                    }`}
                  >
                    {lowStockUnreadCount > 0 ? lowStockUnreadCount : notifications.count}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] shadow-xl p-3 z-50 space-y-3">
                  {/* Low Stock Alerts Section */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between border-b border-[var(--adm-border)] pb-2">
                      <div className="flex items-center gap-1.5">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 ${
                            lowStockUnreadCount > 0 ? 'text-rose-600' : 'text-[var(--adm-gold-ink)]'
                          }`}
                        />
                        <span className="text-xs font-semibold text-[var(--adm-text)]">
                          Low Stock Alerts
                        </span>
                        {lowStockUnreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 text-[10px] font-bold">
                            {lowStockUnreadCount} unread
                          </span>
                        )}
                      </div>
                      {lowStockUnreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllLowStockRead}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400"
                        >
                          <CheckCheck className="w-3 h-3" />
                          <span>Mark all read</span>
                        </button>
                      )}
                    </div>

                    {lowStockAlerts.length === 0 ? (
                      <p className="text-xs text-[var(--adm-text-muted)] py-2 text-center">
                        All product variants have healthy stock.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs pr-0.5">
                        {lowStockAlerts.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => handleLowStockClick(item)}
                            className={`group flex items-start justify-between gap-2 p-2 rounded-xl border cursor-pointer transition-colors ${
                              item.isRead
                                ? 'border-transparent hover:bg-[var(--adm-hover-bg)] opacity-75'
                                : 'border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 dark:border-rose-900/50 dark:bg-rose-950/30'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <img
                                src={item.productImage || '/logo/muskan-logo.webp'}
                                alt={item.productName || 'Product'}
                                className="w-10 h-12 rounded-lg object-cover border border-[var(--adm-border)] bg-white shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  {!item.isRead && (
                                    <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                                  )}
                                  <p className="font-semibold text-[var(--adm-text)] truncate">
                                    {item.productName}
                                  </p>
                                </div>
                                <p className="text-[11px] text-[var(--adm-text-muted)] truncate mt-0.5">
                                  ID: <span className="font-mono">{item.productId}</span> · SKU: <span className="font-mono">{item.sku}</span>
                                </p>
                                <p className="text-[11px] text-[var(--adm-text-muted)] truncate">
                                  {item.colorName} / {item.sizeName}
                                </p>
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                                    Qty: {item.stockQuantity}
                                  </span>
                                  <span className="text-[10px] text-[var(--adm-text-muted)]">
                                    {new Date(item.createdAt).toLocaleString('en-IN', {
                                      day: '2-digit',
                                      month: 'short',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </span>
                                </div>
                              </div>
                            </div>
                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={(e) => handleMarkLowStockRead(e, item.id)}
                                title="Mark as read"
                                className="p-1 rounded-lg text-rose-600 hover:bg-rose-200/70 dark:hover:bg-rose-900/60 shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Store Activity Section */}
                  <div className="flex items-center justify-between border-b border-[var(--adm-border)] pb-2">
                    <span className="text-xs font-semibold text-[var(--adm-text)]">Store Activity</span>
                    <span className="text-[11px] text-[var(--adm-gold-ink)] font-medium">
                      {notifications.count + newReviewCount} updates
                    </span>
                  </div>

                  {newReviewCount > 0 && (
                    <Link
                      href="/admin/secure-panel-19x08/dashboard/reviews"
                      onClick={() => setNotifOpen(false)}
                      className="flex items-center justify-between p-2 rounded-xl bg-amber-50/70 border border-amber-200 hover:bg-amber-100/70 transition-colors text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--adm-text)] truncate">
                          New Customer Reviews
                        </p>
                        <p className="text-[11px] text-[var(--adm-text-muted)] truncate">
                          {newReviewCount} unread private review(s) awaiting view
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-600 text-white shrink-0">
                        {newReviewCount}
                      </span>
                    </Link>
                  )}

                  {notifications.orders.length === 0 && notifications.enquiries.length === 0 ? (
                    <p className="text-xs text-[var(--adm-text-muted)] py-3 text-center">
                      No recent alerts right now.
                    </p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
                      {notifications.orders.map((ord) => (
                        <Link
                          key={ord.id}
                          href="/admin/secure-panel-19x08/dashboard/orders"
                          onClick={() => setNotifOpen(false)}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-[var(--adm-hover-bg)] transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--adm-text)] truncate">
                              Order {ord.orderNumber}
                            </p>
                            <p className="text-[11px] text-[var(--adm-text-muted)] truncate">
                              {ord.customerName}
                            </p>
                          </div>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] shrink-0">
                            {ord.status}
                          </span>
                        </Link>
                      ))}
                      {notifications.enquiries.map((enq) => (
                        <Link
                          key={enq.id}
                          href="/admin/secure-panel-19x08/dashboard/enquiries"
                          onClick={() => setNotifOpen(false)}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-[var(--adm-hover-bg)] transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--adm-text)] truncate">
                              Enquiry: {enq.customerName || enq.name}
                            </p>
                            <p className="text-[11px] text-[var(--adm-text-muted)] truncate">
                              {enq.productName || 'General Enquiry'}
                            </p>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--adm-text-muted)] shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* + Add New Product CTA Button */}
            <Link
              href="/admin/secure-panel-19x08/dashboard/products/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold shadow-xs transition-all whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add New Product</span>
            </Link>

            {/* Admin Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 p-1 pr-2 rounded-full border border-[var(--adm-border)] bg-[var(--adm-card-bg)] hover:border-[var(--adm-gold)] transition-colors shadow-xs"
                aria-label="Admin profile menu"
              >
                <div className="w-7 h-7 rounded-full bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] font-serif text-[11px] font-bold grid place-items-center">
                  {initials}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--adm-text-muted)]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-[var(--adm-border)] bg-[var(--adm-card-bg)] shadow-xl p-2 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-[var(--adm-border)] mb-1">
                    <p className="font-semibold text-[var(--adm-text)] truncate">{displayName}</p>
                    <p className="text-[11px] text-[var(--adm-text-muted)] truncate">{displayRole}</p>
                  </div>
                  <Link
                    href="/admin/secure-panel-19x08/dashboard"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)]"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-[var(--adm-gold-ink)]" />
                    <span>Dashboard Overview</span>
                  </Link>
                  <Link
                    href="/admin/secure-panel-19x08/dashboard/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)]"
                  >
                    <Settings className="w-3.5 h-3.5 text-[var(--adm-gold-ink)]" />
                    <span>Store Settings</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-left mt-1 border-t border-[var(--adm-border)] pt-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
