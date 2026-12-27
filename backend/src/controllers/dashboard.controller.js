import prisma from '../config/prisma.js';
import { sendSuccess } from '../utils/response.js';
import { computeSalesAnalytics } from '../services/salesAnalytics.service.js';

/**
 * GET /api/admin/dashboard/sales-analytics
 * Dynamic Daily / Monthly / Yearly sales overview, time series, category growth & top products.
 */
export const getSalesAnalytics = async (req, res, next) => {
  try {
    const analytics = await computeSalesAnalytics(req.query);
    return sendSuccess(res, {
      message: 'Sales analytics retrieved successfully.',
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/dashboard/stats
 * Provides aggregated analytics, counts, 30-day order trends, and recent boutique activity
 */
export const getDashboardStats = async (req, res, next) => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalProducts,
      totalCategories,
      totalOrders,
      totalEnquiries,
      revenueResult,
      recentOrders,
      topProducts,
      activeFestivals,
      recentEnquiries,
      thirtyDayOrders,
    ] = await Promise.all([
      // Total active products
      prisma.product.count({
        where: { deletedAt: null },
      }),

      // Total categories
      prisma.category.count(),

      // Total orders
      prisma.order.count(),

      // Total enquiries
      prisma.enquiry.count(),

      // Total revenue aggregation
      prisma.order.aggregate({
        _sum: { total: true },
        where: { status: { not: 'CANCELLED' } },
      }),

      // Recent 8 orders
      prisma.order.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          customerPhone: true,
          total: true,
          status: true,
          createdAt: true,
        },
      }),

      // Top 5 selling products
      prisma.product.findMany({
        where: { deletedAt: null, status: 'PUBLISHED' },
        take: 5,
        orderBy: { soldCount: 'desc' },
        select: {
          id: true,
          name: true,
          slug: true,
          basePrice: true,
          soldCount: true,
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { url: true },
          },
          category: {
            select: { name: true },
          },
        },
      }),

      // Active / upcoming festivals
      prisma.festival.findMany({
        where: { isActive: true },
        take: 4,
        orderBy: { startDate: 'asc' },
      }),

      // Recent enquiries
      prisma.enquiry.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          phone: true,
          message: true,
          status: true,
          createdAt: true,
        },
      }),

      // Orders for 30-day trend chart
      prisma.order.findMany({
        where: {
          createdAt: { gte: thirtyDaysAgo },
          status: { not: 'CANCELLED' },
        },
        select: {
          createdAt: true,
          total: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    // Build 30-day timeline series (day by day)
    const chartMap = new Map();
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10); // YYYY-MM-DD
      const displayDate = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
      chartMap.set(key, { date: displayDate, fullDate: key, orders: 0, revenue: 0 });
    }

    thirtyDayOrders.forEach((o) => {
      const key = o.createdAt.toISOString().slice(0, 10);
      if (chartMap.has(key)) {
        const item = chartMap.get(key);
        item.orders += 1;
        item.revenue += Number(o.total || 0);
      }
    });

    const chartData = Array.from(chartMap.values());

    return sendSuccess(res, {
      message: 'Dashboard statistics retrieved successfully.',
      data: {
        summary: {
          totalProducts,
          totalCategories,
          totalOrders,
          totalEnquiries,
          totalRevenue: Number(revenueResult._sum.total || 0),
        },
        chartData,
        recentOrders: recentOrders.map((o) => ({
          ...o,
          total: Number(o.total),
        })),
        topProducts: topProducts.map((p) => ({
          ...p,
          basePrice: Number(p.basePrice),
          imageUrl: p.images?.[0]?.url || '/logo/muskan-logo.webp',
        })),
        activeFestivals,
        recentEnquiries,
      },
    });
  } catch (error) {
    next(error);
  }
};
