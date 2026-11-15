import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * GET /api/admin/customers
 * Admin: Paginated customer directory with order metrics
 */
export const getAdminCustomers = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search, sort = 'recent' } = req.query;

    const take = Math.min(parseInt(limit, 10) || 10, 50);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (search) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { phone: { contains: q } },
        { email: { contains: q } },
        { city: { contains: q } },
      ];
    }

    let orderBy = { createdAt: 'desc' };
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };

    const [total, customers] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        take,
        skip,
        orderBy,
        include: {
          orders: {
            select: {
              id: true,
              orderNumber: true,
              total: true,
              status: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
          },
          _count: {
            select: { orders: true },
          },
        },
      }),
    ]);

    const formatted = customers.map((c) => {
      const totalSpend = c.orders.reduce(
        (sum, o) => (o.status !== 'CANCELLED' ? sum + Number(o.total || 0) : sum),
        0
      );
      const lastOrder = c.orders[0] || null;

      return {
        id: c.id,
        name: c.name || 'Guest Customer',
        phone: c.phone,
        email: c.email,
        address: c.address,
        city: c.city,
        state: c.state,
        pincode: c.pincode,
        totalOrders: c._count.orders,
        totalSpend,
        lastOrderDate: lastOrder ? lastOrder.createdAt : null,
        createdAt: c.createdAt,
      };
    });

    return sendSuccess(res, {
      message: 'Admin customers retrieved successfully.',
      data: formatted,
      meta: {
        total,
        page: currentPage,
        limit: take,
        totalPages: Math.ceil(total / take) || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/customers/:id
 * Admin: Complete customer profile with order history
 */
export const getAdminCustomerById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        orders: {
          orderBy: { createdAt: 'desc' },
          include: {
            items: true,
          },
        },
        couponUsages: {
          include: { coupon: true },
        },
      },
    });

    if (!customer) {
      return sendError(res, { message: 'Customer not found.', statusCode: 404 });
    }

    const totalSpend = customer.orders.reduce(
      (sum, o) => (o.status !== 'CANCELLED' ? sum + Number(o.total || 0) : sum),
      0
    );

    return sendSuccess(res, {
      message: 'Customer retrieved successfully.',
      data: {
        ...customer,
        totalSpend,
        orders: customer.orders.map((o) => ({
          ...o,
          total: Number(o.total),
          subtotal: Number(o.subtotal),
          discountAmount: Number(o.discountAmount),
          deliveryCharge: Number(o.deliveryCharge),
          items: o.items.map((i) => ({
            ...i,
            unitPrice: Number(i.unitPrice),
            subtotal: Number(i.subtotal),
          })),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
