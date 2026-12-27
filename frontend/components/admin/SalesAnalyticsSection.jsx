'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  IndianRupee,
  ShoppingBag,
  PackageCheck,
  Receipt,
  TrendingUp,
  TrendingDown,
  Minus,
  BarChart3,
  PieChart as PieChartIcon,
  Award,
  Layers,
  Calendar,
  RefreshCw,
  AlertCircle,
  ArrowUpRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { getSalesAnalytics } from '@/services/admin.service';
import { formatINR } from '@/lib/utils';

const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const PERIOD_TABS = [
  { key: 'daily', label: 'Daily' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' },
];

function getInitialIstDefaults() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    month: Number(map.month),
    year: Number(map.year),
  };
}

function formatCompactINR(val) {
  const n = Number(val || 0);
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}k`;
  return `₹${Math.round(n)}`;
}

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200/80 dark:border-[var(--line)] rounded-2xl p-5 h-32"
          >
            <div className="flex justify-between items-center mb-4">
              <div className="h-3 w-24 bg-[var(--adm-border)] rounded" />
              <div className="h-9 w-9 rounded-xl bg-[var(--adm-active-bg)]" />
            </div>
            <div className="h-7 w-28 bg-slate-200 dark:bg-white/10 rounded mb-2" />
            <div className="h-3 w-20 bg-slate-100 dark:bg-white/5 rounded" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200/80 dark:border-[var(--line)] rounded-2xl p-6 h-96" />
        <div className="lg:col-span-5 bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200/80 dark:border-[var(--line)] rounded-2xl p-6 h-96" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200/80 dark:border-[var(--line)] rounded-2xl p-6 h-80" />
        <div className="lg:col-span-6 bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200/80 dark:border-[var(--line)] rounded-2xl p-6 h-80" />
      </div>
    </div>
  );
}

export default function SalesAnalyticsSection({ standalone = false }) {
  const defaults = useMemo(() => getInitialIstDefaults(), []);
  const [period, setPeriod] = useState('monthly');
  const [selectedDate, setSelectedDate] = useState(defaults.date);
  const [selectedMonth, setSelectedMonth] = useState(defaults.month);
  const [selectedYear, setSelectedYear] = useState(defaults.year);
  const [chartType, setChartType] = useState('horizontal'); // Horizontal Bar Chart default for Daily/Monthly/Yearly
  const [activeOnlyIntervals, setActiveOnlyIntervals] = useState(false);
  const [pieMode, setPieMode] = useState('share'); // 'share' (Category Sales) | 'increase' (Category Sales Increase)
  const [productLimit, setProductLimit] = useState(5);

  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchAnalytics = useCallback(
    async ({ silent = false } = {}) => {
      try {
        if (silent && analytics) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        setError(null);

        const params = { period };
        if (period === 'daily') {
          params.date = selectedDate;
        } else if (period === 'monthly') {
          params.month = selectedMonth;
          params.year = selectedYear;
        } else {
          params.year = selectedYear;
        }

        const data = await getSalesAnalytics(params);
        setAnalytics(data);
      } catch (err) {
        console.error('Failed to fetch sales analytics:', err);
        setError(err?.message || 'Failed to load sales analytics data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period, selectedDate, selectedMonth, selectedYear]
  );

  useEffect(() => {
    fetchAnalytics({ silent: Boolean(analytics) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, selectedDate, selectedMonth, selectedYear]);

  const yearOptions = useMemo(() => {
    const yrs = analytics?.filter?.availableYears;
    if (Array.isArray(yrs) && yrs.length > 0) return yrs;
    return [defaults.year, defaults.year - 1, defaults.year - 2];
  }, [analytics?.filter?.availableYears, defaults.year]);

  const summary = analytics?.summary || {
    totalRevenue: 0,
    totalOrders: 0,
    totalProductsSold: 0,
    averageOrderValue: 0,
    growthPercentage: 0,
    previousRevenue: 0,
    previousOrders: 0,
    totalCategoryRevenue: 0,
    totalPositiveIncrease: 0,
  };

  const rawSalesSeries = useMemo(() => analytics?.salesSeries || [], [analytics?.salesSeries]);
  const salesSeries = useMemo(() => {
    if (!activeOnlyIntervals) return rawSalesSeries;
    const filtered = rawSalesSeries.filter((pt) => pt.revenue > 0 || pt.orders > 0);
    return filtered.length > 0 ? filtered : rawSalesSeries;
  }, [rawSalesSeries, activeOnlyIntervals]);

  const categories = analytics?.categories || [];
  const categoryIncreases = analytics?.categoryIncreases || [];
  const topProducts = (analytics?.topProducts || []).slice(0, productLimit);
  const filterMeta = analytics?.filter || {};

  const growthVal = Number(summary.growthPercentage || 0);
  const isPositiveGrowth = growthVal > 0;
  const isNegativeGrowth = growthVal < 0;

  // Dynamic height for Horizontal Bar Chart so all bars have clean spacing without crowding
  const horizontalChartHeight = Math.max(300, salesSeries.length * 28);

  const activePieData = pieMode === 'increase' ? categoryIncreases : categories;
  const activePieKey = pieMode === 'increase' ? 'revenueIncrease' : 'revenue';

  return (
    <section id="sales-analytics" className="space-y-6">
      {/* Sales Analytics Header + Period & Date Filter Bar */}
      <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200 dark:border-[var(--line)] rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--adm-active-bg)] border border-[var(--adm-gold)] text-[var(--adm-gold-ink)] text-xs font-semibold">
              <BarChart3 className="w-3.5 h-3.5 text-[var(--adm-gold-ink)]" />
              <span>Real-Time Revenue &amp; Category Intelligence</span>
            </div>
            {standalone ? (
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[var(--text-primary)] pt-1">
                Sales Analytics &amp; Best-Selling Categories
              </h1>
            ) : (
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-slate-900 dark:text-[var(--text-primary)] pt-1">
                Sales Analytics &amp; Best-Selling Categories
              </h2>
            )}
            <p className="text-xs sm:text-sm text-slate-500 dark:text-[var(--text-muted)]">
              Completed boutique orders excluding cancelled, failed, returned, and refunded orders
              {filterMeta.label ? ` · Period: ${filterMeta.label}` : ''}.
            </p>
          </div>

          {/* Selectable Period Tabs & Contextual Date Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Sales period filter"
              className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[var(--bg2)] border border-slate-200 dark:border-[var(--line)]"
            >
              {PERIOD_TABS.map((tab) => {
                const active = period === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPeriod(tab.key)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${active
                      ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] shadow-xs border border-[var(--adm-gold)]'
                      : 'text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]'
                      }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {period === 'daily' && (
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600 shrink-0 hidden sm:block" />
                <input
                  type="date"
                  aria-label="Select date for daily sales"
                  value={selectedDate}
                  max={defaults.date}
                  onChange={(e) => {
                    if (e.target.value) setSelectedDate(e.target.value);
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-300 bg-[#FFFFFF] text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>
            )}

            {period === 'monthly' && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Select month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-300 bg-[#FFFFFF] text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Select year"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-300 bg-[#FFFFFF] text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {period === 'yearly' && (
              <select
                aria-label="Select year for yearly sales"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-300 bg-[#FFFFFF] text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => fetchAnalytics({ silent: true })}
              disabled={refreshing || loading}
              title="Refresh analytics"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-[var(--adm-border)] bg-[var(--adm-card-bg)] text-[var(--adm-text)] hover:bg-[var(--adm-hover-bg)] hover:border-[var(--adm-gold)] transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[var(--adm-gold-ink)]' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Loading / Error States */}
      {loading && !analytics ? (
        <AnalyticsSkeleton />
      ) : error && !analytics ? (
        <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] border border-rose-200 dark:border-rose-500/30 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-rose-700 dark:text-rose-400 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchAnalytics()}
            className="px-4 py-2 rounded-xl bg-[var(--adm-btn-bg)] hover:bg-[var(--adm-btn-hover)] text-white text-xs font-semibold transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : (
        <div className={`space-y-6 transition-opacity duration-200 ${refreshing ? 'opacity-70' : 'opacity-100'}`}>
          {error && (
            <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
              </span>
              <button type="button" onClick={() => fetchAnalytics({ silent: true })} className="underline font-semibold">
                Retry
              </button>
            </div>
          )}

          {/* 1. Sales Overview KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-5 shadow-sm hover:shadow-md hover:border-sky-300 transition-all">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-[var(--text-secondary)]">
                  Total Sales Revenue
                </span>
                <div className="w-9 h-9 rounded-xl bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] flex items-center justify-center shrink-0">
                  <IndianRupee className="w-4 h-4" />
                </div>
              </div>
              <p className="font-serif text-2xl font-bold text-slate-900 dark:text-[var(--text-primary)] tracking-tight">
                {formatINR(summary.totalRevenue)}
              </p>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-1">
                {filterMeta.label || 'Selected period'}
              </p>
            </div>

            <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-5 shadow-sm hover:shadow-md hover:border-sky-300 transition-all">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-[var(--text-secondary)]">
                  Total Orders
                </span>
                <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </div>
              </div>
              <p className="font-serif text-2xl font-bold text-slate-900 dark:text-[var(--text-primary)]">
                {summary.totalOrders.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-1">
                Prev: {summary.previousOrders.toLocaleString('en-IN')} orders
              </p>
            </div>

            <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-5 shadow-sm hover:shadow-md hover:border-sky-300 transition-all">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-[var(--text-secondary)]">
                  Total Products Sold
                </span>
                <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-4 h-4" />
                </div>
              </div>
              <p className="font-serif text-2xl font-bold text-slate-900 dark:text-[var(--text-primary)]">
                {summary.totalProductsSold.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-1">
                Units across {categories.length} {categories.length === 1 ? 'category' : 'categories'}
              </p>
            </div>

            <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-5 shadow-sm hover:shadow-md hover:border-sky-300 transition-all">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-[var(--text-secondary)]">
                  Average Order Value
                </span>
                <div className="w-9 h-9 rounded-xl bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" />
                </div>
              </div>
              <p className="font-serif text-2xl font-bold text-slate-900 dark:text-[var(--text-primary)]">
                {formatINR(summary.averageOrderValue)}
              </p>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-1">
                Per completed order
              </p>
            </div>

            <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-5 shadow-sm hover:shadow-md hover:border-sky-300 transition-all">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 dark:text-[var(--text-secondary)]">
                  Sales Growth
                </span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isPositiveGrowth
                    ? 'bg-emerald-100 text-emerald-700'
                    : isNegativeGrowth
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-100 text-slate-600'
                    }`}
                >
                  {isPositiveGrowth ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : isNegativeGrowth ? (
                    <TrendingDown className="w-4 h-4" />
                  ) : (
                    <Minus className="w-4 h-4" />
                  )}
                </div>
              </div>
              <p
                className={`font-serif text-2xl font-bold ${isPositiveGrowth
                  ? 'text-emerald-700'
                  : isNegativeGrowth
                    ? 'text-rose-700'
                    : 'text-slate-800 dark:text-[var(--text-primary)]'
                  }`}
              >
                {isPositiveGrowth ? `+${growthVal}%` : `${growthVal}%`}
              </p>
              <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-1 truncate">
                {filterMeta.previousLabel || 'vs previous'} ({formatINR(summary.previousRevenue)})
              </p>
            </div>
          </div>

          {/* 2. Charts Grid: Chart 1 (Horizontal Bar Chart for Daily/Monthly/Yearly) & Chart 2 (Category Sales & Increase Pie Chart) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 1: Daily / Monthly / Yearly Sales Horizontal Bar Chart */}
            <div className="lg:col-span-7 bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-6 shadow-sm flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)] flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-blue-600" />
                    <span>Sales Performance ({period.charAt(0).toUpperCase() + period.slice(1)})</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-0.5">
                    {period === 'daily'
                      ? `Hourly revenue horizontal comparison for ${filterMeta.label}`
                      : period === 'monthly'
                        ? `Day-by-day revenue horizontal bar breakdown for ${filterMeta.label}`
                        : `Month-by-month revenue horizontal bar breakdown for ${filterMeta.label}`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  {period !== 'yearly' && summary.totalOrders > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveOnlyIntervals((v) => !v)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${activeOnlyIntervals
                        ? 'bg-[var(--adm-active-bg)] border-[var(--adm-gold)] text-[var(--adm-gold-ink)]'
                        : 'bg-[var(--adm-card-alt)] border-[var(--adm-border)] text-[var(--adm-text-muted)]'
                        }`}
                    >
                      {activeOnlyIntervals ? 'Active Only' : 'All Intervals'}
                    </button>
                  )}

                  <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[var(--bg2)] border border-slate-200 dark:border-[var(--line)]">
                    <button
                      type="button"
                      onClick={() => setChartType('horizontal')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${chartType === 'horizontal'
                        ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] shadow-xs'
                        : 'text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]'
                        }`}
                    >
                      Horizontal Bar
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartType('area')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${chartType === 'area'
                        ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] shadow-xs'
                        : 'text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]'
                        }`}
                    >
                      Line
                    </button>
                  </div>
                </div>
              </div>

              {summary.totalOrders === 0 ? (
                <div className="h-80 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-[var(--line)] rounded-xl bg-slate-50/50 dark:bg-white/[0.02] px-4">
                  <BarChart3 className="w-10 h-10 text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-[var(--text-primary)]">
                    No sales recorded for {filterMeta.label}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-1">
                    Select another date, month, or year to view sales trends.
                  </p>
                </div>
              ) : chartType === 'horizontal' ? (
                <div className="w-full max-h-[380px] overflow-y-auto pr-1">
                  <div style={{ width: '100%', height: `${horizontalChartHeight}px` }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        layout="vertical"
                        data={salesSeries}
                        margin={{ top: 6, right: 20, left: 4, bottom: 6 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--adm-border)" horizontal={false} />
                        <XAxis
                          type="number"
                          tickFormatter={formatCompactINR}
                          tick={{ fontSize: 11, fill: 'var(--adm-text-muted)' }}
                          axisLine={{ stroke: 'var(--adm-border)' }}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={58}
                          tick={{ fontSize: 11, fill: 'var(--adm-text-muted)', fontWeight: 500 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          wrapperStyle={{ zIndex: 40, pointerEvents: 'none' }}
                          cursor={{ fill: 'rgba(201, 163, 74, 0.14)' }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;
                            const pt = payload[0].payload;
                            return (
                              <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200 dark:border-[var(--line)] rounded-xl p-3 shadow-lg text-xs">
                                <p className="font-bold text-slate-900 dark:text-[var(--text-primary)] mb-1">
                                  {pt.tooltipLabel}
                                </p>
                                <p className="text-blue-700 dark:text-sky-400 font-semibold">
                                  Revenue: {formatINR(pt.revenue)}
                                </p>
                                <p className="text-slate-600 dark:text-[var(--text-secondary)]">
                                  Orders: <strong>{pt.orders}</strong> · Units:{' '}
                                  <strong>{pt.productsSold}</strong>
                                </p>
                              </div>
                            );
                          }}
                        />
                        <Bar
                          dataKey="revenue"
                          fill="#2563EB"
                          radius={[0, 6, 6, 0]}
                          barSize={16}
                        >
                          {salesSeries.map((entry, idx) => (
                            <Cell
                              key={entry.key}
                              fill={
                                entry.revenue === 0
                                  ? '#E2E8F0'
                                  : idx % 3 === 0
                                    ? '#2563EB'
                                    : idx % 3 === 1
                                      ? '#7C3AED'
                                      : '#F97316'
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="w-full h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={salesSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="salesPerfBlue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2563EB" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--adm-border)" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: 'var(--adm-text-muted)' }}
                        axisLine={{ stroke: 'var(--adm-border)' }}
                        tickLine={false}
                        interval={period === 'daily' ? 2 : period === 'monthly' ? 3 : 0}
                      />
                      <YAxis
                        tickFormatter={formatCompactINR}
                        tick={{ fontSize: 11, fill: 'var(--adm-text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                        width={58}
                      />
                      <Tooltip
                        wrapperStyle={{ zIndex: 40, pointerEvents: 'none' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const pt = payload[0].payload;
                          return (
                            <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200 dark:border-[var(--line)] rounded-xl p-3 shadow-lg text-xs">
                              <p className="font-bold text-slate-900 dark:text-[var(--text-primary)] mb-1">
                                {pt.tooltipLabel}
                              </p>
                              <p className="text-blue-700 dark:text-sky-400 font-semibold">
                                Revenue: {formatINR(pt.revenue)}
                              </p>
                              <p className="text-slate-600 dark:text-[var(--text-secondary)]">
                                Orders: <strong>{pt.orders}</strong> · Units:{' '}
                                <strong>{pt.productsSold}</strong>
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#7C3AED"
                        strokeWidth={2.5}
                        fill="url(#salesPerfBlue)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Chart 2: Sales by Category & Category Increase Pie/Donut Chart */}
            <div className="lg:col-span-5 bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-6 shadow-sm flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)] flex items-center gap-2">
                    <PieChartIcon className="w-5 h-5 text-purple-600" />
                    <span>
                      {pieMode === 'increase' ? 'Category Sales Increase' : 'Sales by Category'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-0.5">
                    {pieMode === 'increase'
                      ? `Which categories grew ${filterMeta.previousLabel || 'vs previous period'}`
                      : 'Category distribution & growth deltas'}
                  </p>
                </div>

                {/* Pie Mode Switcher: Revenue Share vs Category Sales Increase */}
                <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[var(--bg2)] border border-slate-200 dark:border-[var(--line)] self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setPieMode('share')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${pieMode === 'share'
                      ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] shadow-xs'
                      : 'text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]'
                      }`}
                  >
                    Sales Share
                  </button>
                  <button
                    type="button"
                    onClick={() => setPieMode('increase')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${pieMode === 'increase'
                      ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] shadow-xs'
                      : 'text-[var(--adm-text-muted)] hover:text-[var(--adm-text)]'
                      }`}
                  >
                    Sales Increase
                  </button>
                </div>
              </div>

              {activePieData.length === 0 ? (
                <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 dark:border-[var(--line)] rounded-xl bg-slate-50/50 dark:bg-white/[0.02] px-4">
                  <PieChartIcon className="w-10 h-10 text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-[var(--text-primary)]">
                    {pieMode === 'increase'
                      ? `No category sales increase ${filterMeta.previousLabel || ''}`
                      : 'No category sales yet'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-1">
                    {pieMode === 'increase'
                      ? 'Switch to Sales Share or pick another period with growth over the prior period.'
                      : 'Completed orders with items will populate this pie chart automatically.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="relative w-full h-56">
                    {/* Center Label (behind SVG/Tooltip layer) */}
                    <div className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center text-center px-6">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        {pieMode === 'increase' ? 'Net Increase' : 'Total Sales'}
                      </span>
                      <span className="font-serif text-sm sm:text-base font-bold text-slate-900 dark:text-[var(--text-primary)] leading-tight mt-0.5 max-w-[116px] break-words">
                        {pieMode === 'increase'
                          ? `+${formatINR(summary.totalPositiveIncrease)}`
                          : formatINR(summary.totalCategoryRevenue || summary.totalRevenue)}
                      </span>
                    </div>

                    <div className="relative z-10 w-full h-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={activePieData}
                            dataKey={activePieKey}
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={64}
                            outerRadius={90}
                            paddingAngle={3}
                            stroke="none"
                          >
                            {activePieData.map((entry) => (
                              <Cell key={entry.categoryId} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            wrapperStyle={{ zIndex: 40, pointerEvents: 'none' }}
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const cat = payload[0].payload;
                              return (
                                <div className="bg-[#FFFFFF] dark:bg-[var(--surface)] border border-slate-200 dark:border-[var(--line)] rounded-xl p-3 shadow-lg text-xs">
                                  <p className="font-bold text-slate-900 dark:text-[var(--text-primary)]">
                                    {cat.name}
                                  </p>
                                  {pieMode === 'increase' ? (
                                    <>
                                      <p className="text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                                        +{formatINR(cat.revenueIncrease)} (+{cat.growthPercentage}%)
                                      </p>
                                      <p className="text-slate-600 dark:text-[var(--text-secondary)]">
                                        Share of Growth: <strong>{cat.increaseShare}%</strong>
                                      </p>
                                    </>
                                  ) : (
                                    <>
                                      <p className="text-blue-700 dark:text-sky-400 font-semibold mt-0.5">
                                        {formatINR(cat.revenue)} ({cat.percentage}%)
                                      </p>
                                      <p className="text-slate-600 dark:text-[var(--text-secondary)]">
                                        {cat.productsSold} products sold · Growth:{' '}
                                        <strong>
                                          {cat.growthPercentage > 0 ? `+${cat.growthPercentage}%` : `${cat.growthPercentage}%`}
                                        </strong>
                                      </p>
                                    </>
                                  )}
                                </div>
                              );
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Legend */}
                  <div className="mt-4 space-y-2 max-h-48 overflow-y-auto pr-1">
                    {activePieData.map((cat) => (
                      <div
                        key={cat.categoryId}
                        className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.color }}
                          />
                          <span className="font-semibold text-slate-800 dark:text-[var(--text-primary)] truncate">
                            {cat.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 text-right">
                          {pieMode === 'increase' ? (
                            <>
                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                +{formatINR(cat.revenueIncrease)}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                                +{cat.growthPercentage}%
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-slate-500 dark:text-[var(--text-muted)]">
                                {cat.productsSold} qty
                              </span>
                              {cat.growthPercentage > 0 && (
                                <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700">
                                  <ArrowUpRight className="w-3 h-3" />
                                  +{cat.growthPercentage}%
                                </span>
                              )}
                              <span className="font-bold text-slate-900 dark:text-[var(--text-primary)] min-w-[42px]">
                                {cat.percentage}%
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3. Top Selling Categories & Top Selling Products */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Top Selling Categories */}
            <div className="lg:col-span-6 bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-[var(--line)] mb-5">
                <div>
                  <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)] flex items-center gap-2">
                    <Layers className="w-5 h-5 text-orange-500" />
                    <span>Top Selling Categories</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-0.5">
                    Ranked highest to lowest for {filterMeta.label || 'selected period'}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-semibold">
                  {categories.length} {categories.length === 1 ? 'Category' : 'Categories'}
                </span>
              </div>

              {categories.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-[var(--text-muted)]">
                  No category sales recorded for this period.
                </div>
              ) : (
                <div className="space-y-4">
                  {categories.map((cat, index) => (
                    <div
                      key={cat.categoryId}
                      className="p-3.5 rounded-xl border border-slate-100 dark:border-[var(--line)] hover:border-sky-200 hover:bg-slate-50/60 dark:hover:bg-white/[0.03] transition-all"
                    >
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${index === 0
                              ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)]'
                              : 'bg-[var(--adm-card-alt)] text-[var(--adm-text)]'
                              }`}
                          >
                            #{index + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)] truncate">
                                {cat.name}
                              </p>
                              {cat.growthPercentage > 0 && (
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                                  +{cat.growthPercentage}% ↑
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-[var(--text-muted)]">
                              {cat.productsSold.toLocaleString('en-IN')} products sold · {cat.orderCount}{' '}
                              {cat.orderCount === 1 ? 'order' : 'orders'}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
                            {formatINR(cat.revenue)}
                          </p>
                          <p className="text-xs font-semibold text-blue-600 dark:text-sky-400">
                            {cat.percentage}% of sales
                          </p>
                        </div>
                      </div>

                      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, Math.max(2, cat.percentage))}%`,
                            backgroundColor: cat.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Chart 3: Top Selling Products */}
            <div className="lg:col-span-6 bg-[#FFFFFF] dark:bg-[var(--surface)] rounded-2xl border border-slate-200 dark:border-[var(--line)] p-6 shadow-sm">
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-[var(--line)] mb-5">
                <div>
                  <h3 className="font-serif text-lg font-bold text-slate-900 dark:text-[var(--text-primary)] flex items-center gap-2">
                    <Award className="w-5 h-5 text-purple-600" />
                    <span>Top Selling Products</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] mt-0.5">
                    Best performers by revenue &amp; quantity sold
                  </p>
                </div>

                {(analytics?.topProducts?.length || 0) > 5 && (
                  <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[var(--bg2)] border border-slate-200 dark:border-[var(--line)]">
                    <button
                      type="button"
                      onClick={() => setProductLimit(5)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${productLimit === 5
                        ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)]'
                        : 'text-[var(--adm-text-muted)]'
                        }`}
                    >
                      Top 5
                    </button>
                    <button
                      type="button"
                      onClick={() => setProductLimit(10)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${productLimit === 10
                        ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)]'
                        : 'text-[var(--adm-text-muted)]'
                        }`}
                    >
                      Top 10
                    </button>
                  </div>
                )}
              </div>

              {topProducts.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-[var(--text-muted)]">
                  No products sold in this period.
                </div>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((item, idx) => (
                    <div
                      key={`${item.productId || item.sku || item.name}-${idx}`}
                      className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-100 dark:border-[var(--line)] hover:border-sky-200 hover:bg-slate-50/60 dark:hover:bg-white/[0.03] transition-all"
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${idx === 0
                          ? 'bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)]'
                          : idx === 1
                            ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                            : idx === 2
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-[var(--adm-card-alt)] text-[var(--adm-text-muted)]'
                          }`}
                      >
                        {idx + 1}
                      </span>

                      <div className="relative w-12 h-14 rounded-lg overflow-hidden bg-slate-100 dark:bg-[var(--bg2)] border border-slate-200 dark:border-[var(--line)] shrink-0">
                        <Image
                          src={item.imageUrl || '/logo/muskan-logo.webp'}
                          alt={item.name}
                          fill
                          unoptimized={String(item.imageUrl || '').startsWith('/uploads')}
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        {item.productId ? (
                          <Link
                            href={`/admin/secure-panel-19x08/dashboard/products/${item.productId}/edit`}
                            className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)] hover:text-blue-600 transition-colors truncate block"
                          >
                            {item.name}
                          </Link>
                        ) : (
                          <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)] truncate">
                            {item.name}
                          </p>
                        )}
                        <p className="text-xs text-slate-500 dark:text-[var(--text-muted)] truncate">
                          {item.categoryName}
                          {item.sku ? ` · ${item.sku}` : ''}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-[var(--text-primary)]">
                          {formatINR(item.revenue)}
                        </p>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-[var(--adm-active-bg)] text-[var(--adm-gold-ink)] text-xs font-semibold">
                          {item.quantitySold} sold
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

