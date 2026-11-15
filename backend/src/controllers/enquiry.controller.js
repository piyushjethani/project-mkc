import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * POST /api/enquiries
 * Public: Customer submits an enquiry from PDP or Contact page
 */
export const createEnquiry = async (req, res, next) => {
  try {
    const { name, phone, email, message, productId } = req.body;

    if (!name || !phone || !message) {
      return sendError(res, {
        message: 'Name, mobile phone, and enquiry message are required.',
        statusCode: 400,
      });
    }

    const enquiry = await prisma.enquiry.create({
      data: {
        name: name.trim(),
        phone: phone.trim(),
        email: email?.trim() || null,
        message: message.trim(),
        productId: productId || null,
        status: 'PENDING',
      },
    });

    return sendSuccess(res, {
      message: 'Enquiry submitted successfully! Our boutique stylists will contact you shortly.',
      statusCode: 201,
      data: enquiry,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/admin/enquiries
 * Admin: Paginated enquiries with status filters
 */
export const getAdminEnquiries = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, search } = req.query;

    const take = Math.min(parseInt(limit, 10) || 10, 50);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {};
    if (status) where.status = status;
    if (search) {
      const q = search.trim();
      where.OR = [
        { name: { contains: q } },
        { phone: { contains: q } },
        { email: { contains: q } },
        { message: { contains: q } },
      ];
    }

    const [total, enquiries] = await Promise.all([
      prisma.enquiry.count({ where }),
      prisma.enquiry.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: 'desc' },
        include: {
          product: {
            select: { id: true, name: true, slug: true, sku: true },
          },
        },
      }),
    ]);

    return sendSuccess(res, {
      message: 'Enquiries retrieved successfully.',
      data: enquiries,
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
 * PATCH /api/admin/enquiries/:id
 * Admin: Update enquiry status and internal notes
 */
export const updateEnquiryStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, internalNotes } = req.body;

    const updateData = {};
    if (status) updateData.status = status;
    if (internalNotes !== undefined) updateData.internalNotes = internalNotes;

    const updated = await prisma.enquiry.update({
      where: { id },
      data: updateData,
    });

    return sendSuccess(res, {
      message: 'Enquiry updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/admin/enquiries/:id
 * Admin: Delete enquiry record
 */
export const deleteEnquiry = async (req, res, next) => {
  try {
    const { id } = req.params;

    await prisma.enquiry.delete({
      where: { id },
    });

    return sendSuccess(res, {
      message: 'Enquiry deleted successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
