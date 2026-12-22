import prisma from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';

const IST_OFFSET_MS = 330 * 60 * 1000; // UTC+05:30

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const CATEGORY_COLORS = [
  '#2563EB', // Blue
  '#7C3AED', // Purple
  '#F97316', // Orange
  '#0EA5E9', // Sky Blue
  '#10B981', // Emerald
  '#EC4899', // Rose Pink
  '#64748B', // Neutral Slate
];

function getIstParts(date = new Date()) {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
  };
}

function fromIstParts(year, month, day, hour = 0, minute = 0, second = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second, 0) - IST_OFFSET_MS);
}

function formatYmd(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatHourLabel(hour) {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export function resolveAnalyticsWindow(raw = {}) {
  const period = String(raw.period || 'monthly').trim().toLowerCase();
  if (!['daily', 'monthly', 'yearly'].includes(period)) {
    throw new AppError("Invalid period. Expected 'daily', 'monthly', or 'yearly'.", 400);
  }

  const nowIst = getIstParts(new Date());

  if (period === 'daily') {
    const dateStr = raw.date ? String(raw.date).trim() : formatYmd(nowIst.year, nowIst.month, nowIst.day);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!match) {
      throw new AppError("Invalid 'date' parameter. Expected YYYY-MM-DD.", 400);
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      throw new AppError(`Calendar date '${dateStr}' is not valid.`, 400);
    }

    const start = fromIstParts(year, month, day);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    const prevStart = new Date(start.getTime() - 24 * 60 * 60 * 1000);

    return {
      period,
      year,
      month,
      day,
      dateStr,
      label: `${String(day).padStart(2, '0')} ${MONTH_NAMES_SHORT[month - 1]} ${year}`,
      previousLabel: 'vs previous day',
      start,
      end,
      prevStart,
      prevEnd: start,
    };
  }

  if (period === 'monthly') {
    const year = raw.year !== undefined ? Number(raw.year) : nowIst.year;
    const month = raw.month !== undefined ? Number(raw.month) : nowIst.month;
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      throw new AppError("Invalid 'year' parameter.", 400);
    }
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new AppError("Invalid 'month' parameter (1-12).", 400);
    }

    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

    const start = fromIstParts(year, month, 1);
    const end = fromIstParts(nextYear, nextMonth, 1);
    const prevStart = fromIstParts(prevYear, prevMonth, 1);

    return {
      period,
      year,
      month,
      daysInMonth,
      label: `${MONTH_NAMES_SHORT[month - 1]} ${year}`,
      previousLabel: `vs ${MONTH_NAMES_SHORT[prevMonth - 1]} ${prevYear}`,
      start,
      end,
      prevStart,
      prevEnd: start,
    };
  }

  const year = raw.year !== undefined ? Number(raw.year) : nowIst.year;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new AppError("Invalid 'year' parameter.", 400);
  }

  const start = fromIstParts(year, 1, 1);
  const end = fromIstParts(year + 1, 1, 1);
  const prevStart = fromIstParts(year - 1, 1, 1);

  return {
    period,
    year,
    label: `${year}`,
    previousLabel: `vs ${year - 1}`,
    start,
    end,
    prevStart,
    prevEnd: start,
  };
}

/**
 * Shared Prisma WHERE clause excluding cancelled, failed, returned, RTO, or refunded orders.
 */
export function buildValidSalesWhere(start, end) {
  return {
    createdAt: { gte: start, lt: end },
    status: { not: 'CANCELLED' },
    cancellation: null,
    creditNotes: { none: {} },
    AND: [
      {
        OR: [
          { paymentStatus: null },
          { paymentStatus: { notIn: ['FAILED', 'REFUNDED'] } },
        ],
      },
      {
        OR: [
          { shipmentStatus: null },
          {
            AND: [
              { NOT: { shipmentStatus: { contains: 'RETURN' } } },
              { NOT: { shipmentStatus: { contains: 'RTO' } } },
            ],
          },
        ],
      },
      {
        OR: [
          { shipment: null },
          { shipment: { isRto: false } },
        ],
      },
    ],
  };
}

function buildTimeSeriesBuckets(win) {
  if (win.period === 'daily') {
    return Array.from({ length: 24 }, (_, hour) => ({
      key: String(hour),
      label: formatHourLabel(hour),
      tooltipLabel: `${formatHourLabel(hour)} · ${win.label}`,
      revenue: 0,
      orders: 0,
      productsSold: 0,
    }));
  }

  if (win.period === 'monthly') {
    return Array.from({ length: win.daysInMonth }, (_, idx) => {
      const day = idx + 1;
      return {
        key: String(day),
        label: `${day} ${MONTH_NAMES_SHORT[win.month - 1]}`,
        shortLabel: String(day),
        tooltipLabel: `${String(day).padStart(2, '0')} ${MONTH_NAMES_SHORT[win.month - 1]} ${win.year}`,
        revenue: 0,
        orders: 0,
        productsSold: 0,
      };
    });
  }

  return MONTH_NAMES_SHORT.map((mName, idx) => ({
    key: String(idx + 1),
    label: mName,
    tooltipLabel: `${mName} ${win.year}`,
    revenue: 0,
    orders: 0,
    productsSold: 0,
  }));
}

const ORDER_ANALYTICS_SELECT = {
  id: true,
  total: true,
  createdAt: true,
  items: {
    select: {
      productId: true,
      productName: true,
      productSku: true,
      productImage: true,
      quantity: true,
      unitPrice: true,
      subtotal: true,
      product: {
        select: {
          id: true,
          slug: true,
          categoryId: true,
          category: {
            select: { id: true, name: true, slug: true },
          },
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { url: true },
          },
        },
      },
    },
  },
};

/**
 * Aggregate sales KPIs, time series, category revenue & category growth vs previous period, and top products.
 */
export async function computeSalesAnalytics(query = {}) {
  const win = resolveAnalyticsWindow(query);

  const [currentOrders, previousOrders, dateRange] = await Promise.all([
    prisma.order.findMany({
      where: buildValidSalesWhere(win.start, win.end),
      select: ORDER_ANALYTICS_SELECT,
      orderBy: { createdAt: 'asc' },
    }),

    prisma.order.findMany({
      where: buildValidSalesWhere(win.prevStart, win.prevEnd),
      select: {
        id: true,
        total: true,
        items: {
          select: {
            quantity: true,
            unitPrice: true,
            subtotal: true,
            product: {
              select: {
                categoryId: true,
                category: { select: { id: true, name: true, slug: true } },
              },
            },
          },
        },
      },
    }),

    prisma.order.aggregate({
      _min: { createdAt: true },
      _max: { createdAt: true },
    }),
  ]);

  // Accumulate previous period metrics & per-category revenue for accurate growth deltas
  const seenPrevOrderIds = new Set();
  const prevCatMap = new Map();
  let prevRevenue = 0;

  for (const ord of previousOrders) {
    if (seenPrevOrderIds.has(ord.id)) continue;
    seenPrevOrderIds.add(ord.id);
    prevRevenue += Number(ord.total || 0);

    for (const item of ord.items || []) {
      const qty = Math.max(0, Number(item.quantity || 0));
      const itemRev =
        item.subtotal !== null && item.subtotal !== undefined
          ? Number(item.subtotal)
          : Number(item.unitPrice || 0) * qty;
      const catId = item.product?.category?.id || item.product?.categoryId || 'uncategorized';
      const catName = item.product?.category?.name || 'Other Couture';
      if (!prevCatMap.has(catId)) {
        prevCatMap.set(catId, { name: catName, revenue: 0, productsSold: 0 });
      }
      const prevEntry = prevCatMap.get(catId);
      prevEntry.revenue += itemRev;
      prevEntry.productsSold += qty;
    }
  }
  const prevOrderCount = seenPrevOrderIds.size;

  const series = buildTimeSeriesBuckets(win);
  const categoryMap = new Map();
  const productMap = new Map();
  const seenOrderIds = new Set();

  let totalRevenue = 0;
  let totalProductsSold = 0;
  let totalCategoryItemRevenue = 0;

  for (const order of currentOrders) {
    if (seenOrderIds.has(order.id)) continue;
    seenOrderIds.add(order.id);

    const orderTotal = Number(order.total || 0);
    totalRevenue += orderTotal;

    const ist = getIstParts(new Date(order.createdAt));
    let bucketIndex = 0;
    if (win.period === 'daily') {
      bucketIndex = ist.hour;
    } else if (win.period === 'monthly') {
      bucketIndex = ist.day - 1;
    } else {
      bucketIndex = ist.month - 1;
    }

    const bucket = series[bucketIndex];
    if (bucket) {
      bucket.revenue += orderTotal;
      bucket.orders += 1;
    }

    for (const item of order.items || []) {
      const qty = Math.max(0, Number(item.quantity || 0));
      const itemRev =
        item.subtotal !== null && item.subtotal !== undefined
          ? Number(item.subtotal)
          : Number(item.unitPrice || 0) * qty;

      totalProductsSold += qty;
      totalCategoryItemRevenue += itemRev;
      if (bucket) {
        bucket.productsSold += qty;
      }

      const catId = item.product?.category?.id || item.product?.categoryId || 'uncategorized';
      const catName = item.product?.category?.name || 'Other Couture';
      const catSlug = item.product?.category?.slug || '';

      if (!categoryMap.has(catId)) {
        categoryMap.set(catId, {
          categoryId: catId,
          name: catName,
          slug: catSlug,
          productsSold: 0,
          revenue: 0,
          orderIds: new Set(),
        });
      }
      const catEntry = categoryMap.get(catId);
      catEntry.productsSold += qty;
      catEntry.revenue += itemRev;
      catEntry.orderIds.add(order.id);

      const prodKey = item.productId || item.productSku || item.productName;
      if (!productMap.has(prodKey)) {
        productMap.set(prodKey, {
          productId: item.productId || null,
          name: item.productName || 'Boutique Piece',
          sku: item.productSku || '',
          slug: item.product?.slug || '',
          categoryName: catName,
          imageUrl: item.product?.images?.[0]?.url || item.productImage || '/logo/brand-emblem.jpg',
          quantitySold: 0,
          revenue: 0,
          orderIds: new Set(),
        });
      }
      const prodEntry = productMap.get(prodKey);
      prodEntry.quantitySold += qty;
      prodEntry.revenue += itemRev;
      prodEntry.orderIds.add(order.id);
    }
  }

  const totalOrders = seenOrderIds.size;
  const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  let growthPercentage = 0;
  if (prevRevenue > 0) {
    growthPercentage = Number((((totalRevenue - prevRevenue) / prevRevenue) * 100).toFixed(1));
  } else if (totalRevenue > 0) {
    growthPercentage = 100;
  }

  const categories = Array.from(categoryMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.productsSold - a.productsSold)
    .map((cat, idx) => {
      const prevCatRev = Number(prevCatMap.get(cat.categoryId)?.revenue || 0);
      const revenueIncrease = Number((cat.revenue - prevCatRev).toFixed(2));
      let catGrowth = 0;
      if (prevCatRev > 0) {
        catGrowth = Number((((cat.revenue - prevCatRev) / prevCatRev) * 100).toFixed(1));
      } else if (cat.revenue > 0) {
        catGrowth = 100;
      }

      return {
        categoryId: cat.categoryId,
        name: cat.name,
        slug: cat.slug,
        productsSold: cat.productsSold,
        revenue: Number(cat.revenue.toFixed(2)),
        previousRevenue: Number(prevCatRev.toFixed(2)),
        revenueIncrease,
        growthPercentage: catGrowth,
        orderCount: cat.orderIds.size,
        percentage:
          totalCategoryItemRevenue > 0
            ? Number(((cat.revenue / totalCategoryItemRevenue) * 100).toFixed(1))
            : 0,
        color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      };
    });

  // Categories that saw positive revenue increase vs previous equivalent period (for Category Increase Pie Chart)
  const categoryIncreasesRaw = categories.filter((c) => c.revenueIncrease > 0);
  const totalPositiveIncrease = categoryIncreasesRaw.reduce((sum, c) => sum + c.revenueIncrease, 0);
  const categoryIncreases = categoryIncreasesRaw
    .sort((a, b) => b.revenueIncrease - a.revenueIncrease)
    .map((c) => ({
      ...c,
      increaseShare:
        totalPositiveIncrease > 0
          ? Number(((c.revenueIncrease / totalPositiveIncrease) * 100).toFixed(1))
          : 0,
    }));

  const topProducts = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.quantitySold - a.quantitySold)
    .slice(0, 10)
    .map((p) => ({
      productId: p.productId,
      name: p.name,
      sku: p.sku,
      slug: p.slug,
      categoryName: p.categoryName,
      imageUrl: p.imageUrl,
      quantitySold: p.quantitySold,
      revenue: Number(p.revenue.toFixed(2)),
      orderCount: p.orderIds.size,
    }));

  const currentYear = getIstParts(new Date()).year;
  const minYear = dateRange._min?.createdAt ? getIstParts(new Date(dateRange._min.createdAt)).year : currentYear;
  const maxYear = dateRange._max?.createdAt ? getIstParts(new Date(dateRange._max.createdAt)).year : currentYear;
  const availableYears = [];
  for (let y = Math.max(maxYear, currentYear); y >= Math.min(minYear, currentYear); y--) {
    availableYears.push(y);
  }

  return {
    filter: {
      period: win.period,
      date: win.dateStr || null,
      month: win.month || null,
      year: win.year,
      label: win.label,
      previousLabel: win.previousLabel,
      availableYears,
    },
    summary: {
      totalRevenue: Number(totalRevenue.toFixed(2)),
      totalOrders,
      totalProductsSold,
      averageOrderValue: Number(averageOrderValue.toFixed(2)),
      growthPercentage,
      previousRevenue: Number(prevRevenue.toFixed(2)),
      previousOrders: prevOrderCount,
      totalCategoryRevenue: Number(totalCategoryItemRevenue.toFixed(2)),
      totalPositiveIncrease: Number(totalPositiveIncrease.toFixed(2)),
    },
    salesSeries: series.map((pt) => ({
      ...pt,
      revenue: Number(pt.revenue.toFixed(2)),
    })),
    categories,
    categoryIncreases,
    topProducts,
  };
}

