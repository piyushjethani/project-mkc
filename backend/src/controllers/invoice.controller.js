import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import {
  ensureInvoiceCounter,
  generateCreditNoteForOrder,
  generateInvoiceForOrder,
  getOrInitStoreSettings,
  resolveSafeInvoicePdfPath,
  sanitizeInvoiceFilename,
  serializeCreditNoteForApi,
  serializeInvoiceForApi,
  writeInvoicePdfToPrivateDisk,
} from '../services/invoice.service.js';
import { generateInvoicePdfBuffer } from '../services/pdfInvoice.service.js';
import { sendInvoiceEmail } from '../services/email.service.js';
import { getFinancialYear } from '../utils/gstCalculator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_ASSET_DIR = path.resolve(__dirname, '../../assets/store');

export const storeAssetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)) {
      cb(new Error('Only PNG, JPG, or WebP images (max 2 MB) are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function isOrderOwnedByCustomer(order, customer) {
  if (!order || !customer) return false;
  if (order.customerId && order.customerId === customer.id) return true;
  if (customer.phone && order.customerPhone === customer.phone) return true;
  return false;
}

// =========================================================================
// CUSTOMER ROUTES (requireCustomerAuth)
// =========================================================================

export async function ensureEligibleOrderInvoice(order) {
  if (!order) return null;
  if (order.invoice) return order.invoice;
  const eligibleStatuses = new Set(['CONFIRMED', 'PROCESSING', 'DISPATCHED', 'DELIVERED']);
  const isEligible =
    eligibleStatuses.has(order.status) ||
    String(order.paymentStatus || '').toUpperCase() === 'PAID';
  if (!isEligible) return null;
  return generateInvoiceForOrder(order.id, { enqueueEmail: false });
}

export const getCustomerInvoiceByOrder = async (req, res, next) => {
  try {
    const orderParam = String(req.params.orderId || '').trim();
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderParam }, { orderNumber: orderParam }],
      },
      include: {
        invoice: true,
        creditNotes: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    // Security: return identical 404 for both not-found and not-yours
    if (!order || !isOrderOwnedByCustomer(order, req.customer)) {
      return sendError(res, { message: 'Invoice not found.', statusCode: 404 });
    }

    const invoice = await ensureEligibleOrderInvoice(order);
    if (!invoice) {
      return sendError(res, { message: 'Invoice is generated once the order is confirmed.', statusCode: 404 });
    }

    const storeSettings = await getOrInitStoreSettings();
    return sendSuccess(res, {
      data: {
        invoice: serializeInvoiceForApi(invoice),
        creditNote: serializeCreditNoteForApi(order.creditNotes?.[0] || null),
        storeSettings,
      },
    });
  } catch (error) {
    next(error);
  }
};

export async function streamInvoiceDocumentPdf({ req, res, invoice }) {
  const wantCreditNote = req.query.type === 'credit-note' && invoice.creditNotes?.[0];
  const storeSettings = await getOrInitStoreSettings();

  if (wantCreditNote) {
    const cn = invoice.creditNotes[0];
    let absCnPath = cn.pdfPath ? resolveSafeInvoicePdfPath(cn.pdfPath) : null;
    if (!absCnPath || !fs.existsSync(absCnPath)) {
      const buf = await generateInvoicePdfBuffer({
        invoice: serializeInvoiceForApi(invoice),
        storeSettings,
        creditNote: serializeCreditNoteForApi(cn),
      });
      const written = writeInvoicePdfToPrivateDisk({
        customerKey: invoice.order?.customerId || 'guest',
        invoiceNumber: cn.creditNoteNumber,
        pdfBuffer: buf,
      });
      absCnPath = written.absPath;
    }
    const filename = `CreditNote-${sanitizeInvoiceFilename(cn.creditNoteNumber)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return fs.createReadStream(absCnPath).pipe(res);
  }

  let absPath = invoice.pdfPath ? resolveSafeInvoicePdfPath(invoice.pdfPath) : null;
  if (!absPath || !fs.existsSync(absPath)) {
    const buf = await generateInvoicePdfBuffer({
      invoice: serializeInvoiceForApi(invoice),
      storeSettings,
    });
    const written = writeInvoicePdfToPrivateDisk({
      customerKey: invoice.order?.customerId || 'guest',
      invoiceNumber: invoice.invoiceNumber,
      pdfBuffer: buf,
    });
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { pdfPath: written.relativePath },
    });
    absPath = written.absPath;
  }

  const safeFilename = `Invoice-${sanitizeInvoiceFilename(invoice.invoiceNumber)}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  return fs.createReadStream(absPath).pipe(res);
}

export const downloadCustomerInvoicePdf = async (req, res, next) => {
  try {
    const invoiceId = String(req.params.id || '').trim();
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: {
        order: true,
        creditNotes: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!invoice || !isOrderOwnedByCustomer(invoice.order, req.customer)) {
      return sendError(res, { message: 'Invoice not found.', statusCode: 404 });
    }

    return streamInvoiceDocumentPdf({ req, res, invoice });
  } catch (error) {
    next(error);
  }
};

export const resendCustomerInvoiceEmail = async (req, res, next) => {
  try {
    const invoiceId = String(req.params.id || '').trim();
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
      include: { order: true },
    });

    if (!invoice || !isOrderOwnedByCustomer(invoice.order, req.customer)) {
      return sendError(res, { message: 'Invoice not found.', statusCode: 404 });
    }

    const result = await sendInvoiceEmail(invoice.id);
    if (!result.sent) {
      return sendError(res, {
        message: result.reason || 'Could not send invoice email.',
        statusCode: 400,
      });
    }

    return sendSuccess(res, {
      message: `Invoice ${invoice.invoiceNumber} has been sent to ${result.to}.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN ROUTES (requireAuth)
// =========================================================================

export const listAdminInvoices = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 15,
      search = '',
      emailStatus,
      startDate,
      endDate,
    } = req.query;

    const take = Math.min(parseInt(limit, 10) || 15, 50);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = { AND: [] };
    if (search.trim()) {
      const q = search.trim();
      where.AND.push({
        OR: [
          { invoiceNumber: { contains: q } },
          { order: { orderNumber: { contains: q } } },
          { order: { customerName: { contains: q } } },
          { order: { customerPhone: { contains: q } } },
        ],
      });
    }
    if (emailStatus && ['PENDING', 'SENT', 'FAILED'].includes(emailStatus)) {
      where.AND.push({ emailStatus });
    }
    if (startDate) {
      where.AND.push({ invoiceDate: { gte: new Date(startDate) } });
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      where.AND.push({ invoiceDate: { lte: end } });
    }
    if (where.AND.length === 0) delete where.AND;

    const [total, invoices] = await Promise.all([
      prisma.invoice.count({ where }),
      prisma.invoice.findMany({
        where,
        take,
        skip,
        orderBy: { createdAt: 'desc' },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              customerName: true,
              customerPhone: true,
              customerEmail: true,
              status: true,
              paymentMethod: true,
              paymentStatus: true,
            },
          },
          creditNotes: { take: 1, orderBy: { createdAt: 'desc' } },
        },
      }),
    ]);

    return sendSuccess(res, {
      data: {
        invoices: invoices.map((inv) => ({
          ...serializeInvoiceForApi(inv),
          order: inv.order,
          creditNote: serializeCreditNoteForApi(inv.creditNotes?.[0] || null),
        })),
      },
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

export const getAdminInvoiceDetail = async (req, res, next) => {
  try {
    const id = String(req.params.id || '').trim();
    const invoice = await prisma.invoice.findFirst({
      where: { OR: [{ id }, { orderId: id }] },
      include: {
        order: true,
        creditNotes: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!invoice) {
      return sendError(res, { message: 'Invoice not found.', statusCode: 404 });
    }

    const storeSettings = await getOrInitStoreSettings();
    return sendSuccess(res, {
      data: {
        invoice: serializeInvoiceForApi(invoice),
        creditNote: serializeCreditNoteForApi(invoice.creditNotes?.[0] || null),
        storeSettings,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const downloadAdminInvoicePdf = async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: {
        order: true,
        creditNotes: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!invoice) {
      return sendError(res, { message: 'Invoice not found.', statusCode: 404 });
    }

    return streamInvoiceDocumentPdf({ req, res, invoice });
  } catch (error) {
    next(error);
  }
};

export const resendAdminInvoiceEmail = async (req, res, next) => {
  try {
    const result = await sendInvoiceEmail(req.params.id);
    if (!result.sent) {
      return sendError(res, {
        message: result.reason || 'No email address configured on this order.',
        statusCode: 400,
      });
    }
    return sendSuccess(res, {
      message: `Invoice resent cleanly to ${result.to}.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const generateAdminInvoiceForOrder = async (req, res, next) => {
  try {
    const orderId = String(req.params.orderId || '').trim();
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: orderId }, { orderNumber: orderId }] },
    });
    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const invoice = await generateInvoiceForOrder(order.id, { enqueueEmail: false });
    if (order.status === 'CANCELLED') {
      await generateCreditNoteForOrder(order.id, 'Order cancelled').catch(() => {});
    }

    return sendSuccess(res, {
      message: `Invoice ${invoice.invoiceNumber} ready.`,
      data: { invoice: serializeInvoiceForApi(invoice) },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminStoreSettings = async (req, res, next) => {
  try {
    const settings = await getOrInitStoreSettings();
    const fy = getFinancialYear(new Date());
    await ensureInvoiceCounter(prisma, fy);
    const counter = await prisma.invoiceCounter.findUnique({ where: { financialYear: fy } });

    return sendSuccess(res, {
      data: {
        storeSettings: settings,
        currentFinancialYear: fy,
        counter,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateAdminStoreSettings = async (req, res, next) => {
  try {
    const current = await getOrInitStoreSettings();
    const {
      businessName,
      address,
      city,
      pincode,
      gstin,
      state,
      stateCode,
      phone1,
      phone2,
      logoPath,
      signaturePath,
      invoiceTerms,
      invoicePrefix,
      lastNumber,
    } = req.body || {};

    const updated = await prisma.storeSetting.update({
      where: { id: current.id },
      data: {
        businessName: businessName !== undefined ? String(businessName).trim() : undefined,
        address: address !== undefined ? String(address).trim() : undefined,
        city: city !== undefined ? String(city).trim() : undefined,
        pincode: pincode !== undefined ? String(pincode).trim() : undefined,
        gstin: gstin !== undefined ? String(gstin).trim().toUpperCase() : undefined,
        state: state !== undefined ? String(state).trim() : undefined,
        stateCode: stateCode !== undefined ? String(stateCode).trim() : undefined,
        phone1: phone1 !== undefined ? String(phone1).trim() : undefined,
        phone2: phone2 !== undefined ? String(phone2).trim() : undefined,
        logoPath: logoPath !== undefined ? String(logoPath || '').trim() || null : undefined,
        signaturePath:
          signaturePath !== undefined ? String(signaturePath || '').trim() || null : undefined,
        invoiceTerms: invoiceTerms !== undefined ? String(invoiceTerms) : undefined,
        invoicePrefix:
          invoicePrefix !== undefined
            ? String(invoicePrefix).trim().toUpperCase() || 'MC'
            : undefined,
      },
    });

    const fy = getFinancialYear(new Date());
    await ensureInvoiceCounter(prisma, fy);

    if (lastNumber !== undefined && !Number.isNaN(Number(lastNumber))) {
      const parsedLast = Math.max(0, parseInt(lastNumber, 10));
      await prisma.invoiceCounter.update({
        where: { financialYear: fy },
        data: { lastNumber: parsedLast },
      });
    }

    const counter = await prisma.invoiceCounter.findUnique({ where: { financialYear: fy } });
    return sendSuccess(res, {
      message: 'Invoice settings updated successfully.',
      data: { storeSettings: updated, currentFinancialYear: fy, counter },
    });
  } catch (error) {
    next(error);
  }
};

export const uploadAdminStoreAsset = async (req, res, next) => {
  try {
    const kind = req.body?.kind === 'signature' ? 'signature' : 'logo';
    if (!req.file) {
      return sendError(res, { message: 'Image file is required.', statusCode: 400 });
    }

    fs.mkdirSync(STORE_ASSET_DIR, { recursive: true });
    const ext =
      req.file.mimetype === 'image/png'
        ? 'png'
        : req.file.mimetype === 'image/webp'
        ? 'webp'
        : 'jpg';
    const fileName = `${kind}-${Date.now()}.${ext}`;
    const absPath = path.join(STORE_ASSET_DIR, fileName);
    fs.writeFileSync(absPath, req.file.buffer);

    const field = kind === 'signature' ? 'signaturePath' : 'logoPath';
    const relativeStorePath = `backend/assets/store/${fileName}`;
    await getOrInitStoreSettings();
    const updated = await prisma.storeSetting.update({
      where: { id: 'default' },
      data: { [field]: relativeStorePath },
    });

    return sendSuccess(res, {
      message: `${kind === 'signature' ? 'Signature' : 'Logo'} uploaded cleanly.`,
      data: { [field]: relativeStorePath, storeSettings: updated },
    });
  } catch (error) {
    next(error);
  }
};
