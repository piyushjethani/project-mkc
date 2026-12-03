import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import {
  encryptSecret,
  maskAccountNumber,
  maskUpiId,
  resolveBankFromIfsc,
} from '../utils/crypto.js';
import { generateCreditNoteForOrder } from '../services/invoice.service.js';

const MAX_SAVED_ADDRESSES = 5;
const VALID_ADDRESS_LABELS = new Set(['Home', 'Work', 'Other']);
const CANCELLABLE_STATUSES = new Set(['NEW', 'CONFIRMED', 'PROCESSING']);
const CANCEL_REASONS = new Set([
  'Ordered by mistake',
  'Wrong size/color',
  'Found a better price',
  'Delivery taking too long',
  'Want to change address',
  'Other',
]);
const FORBIDDEN_CARD_KEYS = [
  'cardNumber',
  'card_number',
  'cvv',
  'cvc',
  'cardCvv',
  'expiry',
  'expiryDate',
  'cardExpiry',
  'cardPin',
];

const computeDiscountedPrice = (basePrice, discountType, discountValue) => {
  const base = Number(basePrice) || 0;
  const val = Number(discountValue) || 0;
  if (discountType === 'PERCENT' && val > 0) {
    return Math.max(0, Math.round(base - (base * val) / 100));
  }
  if (discountType === 'FLAT' && val > 0) {
    return Math.max(0, Math.round(base - val));
  }
  return base;
};

const formatOrderPayload = (order) => ({
  id: order.id,
  orderNumber: order.orderNumber,
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  customerEmail: order.customerEmail,
  shippingAddress: order.shippingAddress,
  city: order.city,
  state: order.state,
  pincode: order.pincode,
  notes: order.notes,
  subtotal: Number(order.subtotal),
  discountAmount: Number(order.discountAmount),
  deliveryCharge: Number(order.deliveryCharge),
  total: Number(order.total),
  couponCode: order.couponCode,
  status: order.status,
  canCancel: CANCELLABLE_STATUSES.has(order.status),
  paymentMethod: order.paymentMethod || 'ONLINE',
  paymentStatus: order.paymentStatus || 'PENDING',
  courier: order.courier,
  trackingNumber: order.trackingNumber,
  trackingUrl: order.trackingUrl,
  awbCode: order.awbCode,
  shipmentStatus: order.shipmentStatus,
  estimatedDelivery: order.estimatedDelivery,
  pickedUpAt: order.pickedUpAt,
  deliveredAt: order.deliveredAt,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
  items: (order.items || []).map((item) => ({
    id: item.id,
    productId: item.productId,
    variantId: item.variantId,
    productName: item.productName,
    productSlug: item.product?.slug || null,
    productSku: item.productSku,
    colorName: item.colorName,
    sizeName: item.sizeName,
    productImage: item.productImage,
    unitPrice: Number(item.unitPrice),
    quantity: item.quantity,
    subtotal: Number(item.subtotal),
  })),
  statusHistory: order.statusHistory || [],
  cancellation: order.cancellation || null,
  invoice: order.invoice
    ? {
        id: order.invoice.id,
        invoiceNumber: order.invoice.invoiceNumber,
        invoiceDate: order.invoice.invoiceDate,
        emailStatus: order.invoice.emailStatus,
        emailSentAt: order.invoice.emailSentAt,
      }
    : null,
  creditNote: order.creditNotes?.[0]
    ? {
        id: order.creditNotes[0].id,
        creditNoteNumber: order.creditNotes[0].creditNoteNumber,
        issuedAt: order.creditNotes[0].issuedAt,
      }
    : null,
});

const syncCustomerPrimaryAddress = async (tx, customerId, addressRecord) => {
  if (!addressRecord) {
    await tx.customer.update({
      where: { id: customerId },
      data: { address: null, city: null, state: null, pincode: null },
    });
    return;
  }
  const combined = [addressRecord.houseStreet, addressRecord.area, addressRecord.landmark]
    .filter(Boolean)
    .join(', ');
  await tx.customer.update({
    where: { id: customerId },
    data: {
      address: combined,
      city: addressRecord.city,
      state: addressRecord.state,
      pincode: addressRecord.pincode,
    },
  });
};

const validateAddressPayload = (body) => {
  const label = VALID_ADDRESS_LABELS.has(body.label) ? body.label : 'Home';
  const fullName = String(body.fullName || '').trim();
  const phone = String(body.phone || '').replace(/\D/g, '').slice(-10);
  const houseStreet = String(body.houseStreet || '').trim();
  const area = String(body.area || '').trim();
  const landmark = String(body.landmark || '').trim() || null;
  const city = String(body.city || '').trim();
  const state = String(body.state || '').trim();
  const pincode = String(body.pincode || '').replace(/\D/g, '');
  const isDefault = Boolean(body.isDefault);

  if (fullName.length < 2) return { error: 'Full name must be at least 2 characters.' };
  if (!/^[6-9]\d{9}$/.test(phone) && phone.length !== 10) {
    return { error: 'Please enter a valid 10-digit mobile number.' };
  }
  if (!/^\d{10}$/.test(phone)) return { error: 'Phone number must be 10 digits.' };
  if (houseStreet.length < 3) return { error: 'House / Street address is required.' };
  if (area.length < 2) return { error: 'Area / Locality is required.' };
  if (city.length < 2) return { error: 'City is required.' };
  if (state.length < 2) return { error: 'State is required.' };
  if (!/^\d{6}$/.test(pincode)) return { error: 'Pincode must be a valid 6-digit number.' };

  return {
    data: { label, fullName, phone, houseStreet, area, landmark, city, state, pincode, isDefault },
  };
};

// =========================================================================
// 1. SAVED ADDRESSES (MAX 5)
// =========================================================================

export const getAddresses = async (req, res, next) => {
  try {
    const addresses = await prisma.customerAddress.findMany({
      where: { customerId: req.customer.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });

    return sendSuccess(res, {
      data: { addresses, maxAddresses: MAX_SAVED_ADDRESSES },
    });
  } catch (error) {
    next(error);
  }
};

export const createAddress = async (req, res, next) => {
  try {
    const existingCount = await prisma.customerAddress.count({
      where: { customerId: req.customer.id },
    });

    if (existingCount >= MAX_SAVED_ADDRESSES) {
      return sendError(res, {
        message: `You can save a maximum of ${MAX_SAVED_ADDRESSES} addresses. Please delete or edit an existing one.`,
        statusCode: 400,
      });
    }

    const parsed = validateAddressPayload(req.body);
    if (parsed.error) {
      return sendError(res, { message: parsed.error, statusCode: 400 });
    }

    const shouldBeDefault = parsed.data.isDefault || existingCount === 0;

    const created = await prisma.$transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx.customerAddress.updateMany({
          where: { customerId: req.customer.id },
          data: { isDefault: false },
        });
      }

      const addr = await tx.customerAddress.create({
        data: {
          customerId: req.customer.id,
          ...parsed.data,
          isDefault: shouldBeDefault,
        },
      });

      if (shouldBeDefault) {
        await syncCustomerPrimaryAddress(tx, req.customer.id, addr);
      }

      return addr;
    });

    return sendSuccess(res, {
      message: 'Address saved successfully.',
      statusCode: 201,
      data: { address: created },
    });
  } catch (error) {
    next(error);
  }
};

export const updateAddress = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.customerAddress.findFirst({
      where: { id, customerId: req.customer.id },
    });

    if (!existing) {
      return sendError(res, { message: 'Address not found.', statusCode: 404 });
    }

    const parsed = validateAddressPayload(req.body);
    if (parsed.error) {
      return sendError(res, { message: parsed.error, statusCode: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.isDefault) {
        await tx.customerAddress.updateMany({
          where: { customerId: req.customer.id, id: { not: id } },
          data: { isDefault: false },
        });
      }

      const addr = await tx.customerAddress.update({
        where: { id },
        data: {
          ...parsed.data,
          isDefault: existing.isDefault && !req.body.hasOwnProperty('isDefault')
            ? existing.isDefault
            : parsed.data.isDefault,
        },
      });

      if (addr.isDefault) {
        await syncCustomerPrimaryAddress(tx, req.customer.id, addr);
      }

      return addr;
    });

    return sendSuccess(res, {
      message: 'Address updated successfully.',
      data: { address: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAddress = async (req, res, next) => {
  try {
    const { id } = req.params;

    const existing = await prisma.customerAddress.findFirst({
      where: { id, customerId: req.customer.id },
    });

    if (!existing) {
      return sendError(res, { message: 'Address not found.', statusCode: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.customerAddress.delete({ where: { id } });

      if (existing.isDefault) {
        const replacement = await tx.customerAddress.findFirst({
          where: { customerId: req.customer.id },
          orderBy: { createdAt: 'desc' },
        });

        if (replacement) {
          await tx.customerAddress.update({
            where: { id: replacement.id },
            data: { isDefault: true },
          });
          await syncCustomerPrimaryAddress(tx, req.customer.id, replacement);
        } else {
          await syncCustomerPrimaryAddress(tx, req.customer.id, null);
        }
      }
    });

    return sendSuccess(res, { message: 'Address removed successfully.' });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 2. CUSTOMER ORDERS & CANCELLATION
// =========================================================================

export const getCustomerOrders = async (req, res, next) => {
  try {
    const { filter = 'all', search = '' } = req.query;

    const ownershipClauses = [{ customerId: req.customer.id }];
    if (req.customer.phone) {
      ownershipClauses.push({ customerPhone: req.customer.phone });
    }

    const where = { AND: [{ OR: ownershipClauses }] };

    if (filter === 'active') {
      where.AND.push({ status: { in: ['NEW', 'CONFIRMED', 'PROCESSING', 'DISPATCHED'] } });
    } else if (filter === 'delivered') {
      where.AND.push({ status: 'DELIVERED' });
    } else if (filter === 'cancelled') {
      where.AND.push({ status: 'CANCELLED' });
    }

    const cleanSearch = String(search || '').trim();
    if (cleanSearch) {
      where.AND.push({ orderNumber: { contains: cleanSearch } });
    }

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
          include: {
            product: { select: { slug: true } },
          },
        },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        cancellation: true,
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            invoiceDate: true,
            emailStatus: true,
            emailSentAt: true,
          },
        },
        creditNotes: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, creditNoteNumber: true, issuedAt: true },
        },
      },
    });

    return sendSuccess(res, {
      data: { orders: orders.map(formatOrderPayload) },
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerOrderDetail = async (req, res, next) => {
  try {
    const { orderNumber } = req.params;

    const ownershipClauses = [{ customerId: req.customer.id }];
    if (req.customer.phone) {
      ownershipClauses.push({ customerPhone: req.customer.phone });
    }

    const order = await prisma.order.findFirst({
      where: {
        orderNumber: orderNumber.trim(),
        OR: ownershipClauses,
      },
      include: {
        items: {
          include: {
            product: { select: { slug: true } },
          },
        },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        cancellation: true,
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            invoiceDate: true,
            emailStatus: true,
            emailSentAt: true,
          },
        },
        creditNotes: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, creditNoteNumber: true, issuedAt: true },
        },
      },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      data: { order: formatOrderPayload(order) },
    });
  } catch (error) {
    next(error);
  }
};

export const cancelCustomerOrder = async (req, res, next) => {
  try {
    const { orderNumber } = req.params;
    const { reason, comment } = req.body;

    const cleanReason = String(reason || '').trim();
    const cleanComment = String(comment || '').trim();

    if (!cleanReason || !CANCEL_REASONS.has(cleanReason)) {
      return sendError(res, {
        message: 'Please select a valid cancellation reason.',
        statusCode: 400,
      });
    }

    if (cleanReason === 'Other' && cleanComment.length < 3) {
      return sendError(res, {
        message: 'Please provide details when selecting "Other" as your cancellation reason.',
        statusCode: 400,
      });
    }

    const ownershipClauses = [{ customerId: req.customer.id }];
    if (req.customer.phone) {
      ownershipClauses.push({ customerPhone: req.customer.phone });
    }

    const order = await prisma.order.findFirst({
      where: {
        orderNumber: orderNumber.trim(),
        OR: ownershipClauses,
      },
      include: { items: true, cancellation: true },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    if (!CANCELLABLE_STATUSES.has(order.status) || order.cancellation) {
      return sendError(res, {
        message: 'This order cannot be cancelled once it has been shipped, delivered, or already cancelled.',
        statusCode: 400,
      });
    }

    const isOnlinePaid =
      String(order.paymentMethod || '').toUpperCase() !== 'COD' &&
      String(order.paymentStatus || '').toUpperCase() === 'PAID';

    const refundStatus = isOnlinePaid ? 'INITIATED' : 'NOT_REQUIRED';
    const refundNote = isOnlinePaid
      ? 'Full refund has been initiated to your original payment method and typically reflects in 5–7 business days.'
      : 'Cash on Delivery order cancelled before dispatch — no payment was charged.';

    const updatedOrder = await prisma.$transaction(async (tx) => {
      // Restore inventory cleanly
      for (const item of order.items) {
        if (item.variantId) {
          await tx.productVariant.updateMany({
            where: { id: item.variantId },
            data: { stock: { increment: item.quantity } },
          });
        }
        if (item.productId) {
          await tx.product.updateMany({
            where: { id: item.productId, soldCount: { gte: item.quantity } },
            data: { soldCount: { decrement: item.quantity } },
          });
        }
      }

      await tx.cancellation.create({
        data: {
          orderId: order.id,
          customerId: req.customer.id,
          reason: cleanReason,
          comment: cleanComment || null,
          refundStatus,
          refundNote,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: 'CANCELLED',
          eventCode: 'CUSTOMER_CANCELLED',
          notes: `Cancelled by customer · Reason: ${cleanReason}${cleanComment ? ` (${cleanComment})` : ''}`,
        },
      });

      return tx.order.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          shipmentStatus: 'CANCELLED',
        },
        include: {
          items: { include: { product: { select: { slug: true } } } },
          statusHistory: { orderBy: { createdAt: 'asc' } },
          cancellation: true,
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              invoiceDate: true,
              emailStatus: true,
              emailSentAt: true,
            },
          },
          creditNotes: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, creditNoteNumber: true, issuedAt: true },
          },
        },
      });
    });

    // Generate Credit Note automatically if an invoice already exists for this order
    setImmediate(() => {
      generateCreditNoteForOrder(order.id, `${cleanReason}${cleanComment ? ` (${cleanComment})` : ''}`).catch(
        (err) => console.warn('[CreditNote] Customer cancel note error:', err.message)
      );
    });

    return sendSuccess(res, {
      message: 'Your order has been cancelled successfully.',
      data: { order: formatOrderPayload(updatedOrder) },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 3. WISHLIST (SYNCED WITH DATABASE & LIVE STOCK)
// =========================================================================

const fetchHydratedWishlist = async (customerId) => {
  const wishlist = await prisma.wishlist.findUnique({
    where: { customerId },
    include: {
      items: {
        orderBy: { createdAt: 'desc' },
        include: {
          product: {
            include: {
              category: { select: { id: true, name: true, slug: true } },
              images: { orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }] },
              variants: {
                include: {
                  color: { select: { id: true, name: true, hex: true } },
                  size: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!wishlist) return [];

  return wishlist.items
    .filter((entry) => entry.product && !entry.product.deletedAt && entry.product.status === 'PUBLISHED')
    .map((entry) => {
      const p = entry.product;
      const totalStock = (p.variants || []).reduce((sum, v) => sum + (v.stock || 0), 0);
      const firstInStockVariant =
        (p.variants || []).find((v) => v.stock > 0) || (p.variants || [])[0] || null;
      const effectivePrice = computeDiscountedPrice(
        firstInStockVariant?.priceOverride || p.basePrice,
        p.discountType,
        p.discountValue
      );

      return {
        id: p.id,
        productId: p.id,
        name: p.name,
        slug: p.slug,
        sku: p.sku,
        categoryName: p.category?.name || '',
        basePrice: Number(p.basePrice),
        price: effectivePrice,
        primaryImage: p.images?.[0]?.url || null,
        image: p.images?.[0]?.url || null,
        totalStock,
        inStock: totalStock > 0,
        defaultVariant: firstInStockVariant
          ? {
              id: firstInStockVariant.id,
              sku: firstInStockVariant.sku,
              stock: firstInStockVariant.stock,
              colorName: firstInStockVariant.color?.name || 'Standard',
              colorHex: firstInStockVariant.color?.hex || '#111111',
              sizeName: firstInStockVariant.size?.name || 'Free Size',
            }
          : null,
        addedAt: entry.createdAt,
      };
    });
};

const ensureWishlistRecord = async (customerId) => {
  const existing = await prisma.wishlist.findUnique({ where: { customerId } });
  if (existing) return existing;
  return prisma.wishlist.create({
    data: {
      customerId,
      wishlistToken: `wl_${customerId}`,
    },
  });
};

export const getCustomerWishlist = async (req, res, next) => {
  try {
    const items = await fetchHydratedWishlist(req.customer.id);
    return sendSuccess(res, { data: { items } });
  } catch (error) {
    next(error);
  }
};

export const addWishlistProduct = async (req, res, next) => {
  try {
    const { productId } = req.body;
    if (!productId) {
      return sendError(res, { message: 'Product ID is required.', statusCode: 400 });
    }

    const product = await prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true },
    });

    if (!product) {
      return sendError(res, { message: 'Product not found.', statusCode: 404 });
    }

    const wishlist = await ensureWishlistRecord(req.customer.id);

    await prisma.wishlistItem.upsert({
      where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
      update: {},
      create: { wishlistId: wishlist.id, productId },
    });

    const items = await fetchHydratedWishlist(req.customer.id);
    return sendSuccess(res, {
      message: 'Added to wishlist.',
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

export const syncCustomerWishlist = async (req, res, next) => {
  try {
    const productIds = Array.isArray(req.body?.productIds)
      ? [...new Set(req.body.productIds.filter((id) => typeof id === 'string' && id.trim()))]
      : [];

    if (productIds.length > 0) {
      const validProducts = await prisma.product.findMany({
        where: { id: { in: productIds }, deletedAt: null },
        select: { id: true },
      });

      if (validProducts.length > 0) {
        const wishlist = await ensureWishlistRecord(req.customer.id);
        await prisma.wishlistItem.createMany({
          data: validProducts.map((p) => ({
            wishlistId: wishlist.id,
            productId: p.id,
          })),
          skipDuplicates: true,
        });
      }
    }

    const items = await fetchHydratedWishlist(req.customer.id);
    return sendSuccess(res, { data: { items } });
  } catch (error) {
    next(error);
  }
};

export const removeWishlistProduct = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const wishlist = await prisma.wishlist.findUnique({
      where: { customerId: req.customer.id },
    });

    if (wishlist) {
      await prisma.wishlistItem.deleteMany({
        where: { wishlistId: wishlist.id, productId },
      });
    }

    const items = await fetchHydratedWishlist(req.customer.id);
    return sendSuccess(res, {
      message: 'Removed from wishlist.',
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 4. REFUND ACCOUNT (COD REFUNDS ONLY — AES-256-GCM ENCRYPTED AT REST)
// =========================================================================

const formatSafeRefundAccount = (record) => {
  if (!record) return null;
  return {
    id: record.id,
    accountType: record.accountType,
    maskedUpiId: record.upiId ? maskUpiId(record.upiId) : null,
    accountHolderName: record.accountHolderName || null,
    maskedAccountNumber: record.maskedAccountNumber || null,
    ifscCode: record.ifscCode || null,
    bankName: record.bankName || null,
    updatedAt: record.updatedAt,
  };
};

export const getRefundAccount = async (req, res, next) => {
  try {
    const record = await prisma.refundAccount.findUnique({
      where: { customerId: req.customer.id },
    });

    return sendSuccess(res, {
      data: { refundAccount: formatSafeRefundAccount(record) },
    });
  } catch (error) {
    next(error);
  }
};

export const upsertRefundAccount = async (req, res, next) => {
  try {
    const payload = req.body || {};

    // Strictly forbid storing card numbers or CVV anywhere
    for (const key of FORBIDDEN_CARD_KEYS) {
      if (payload[key] !== undefined && payload[key] !== null && payload[key] !== '') {
        return sendError(res, {
          message: 'Card numbers and CVV details are never stored. Please use UPI ID or Bank Account for COD refunds.',
          statusCode: 400,
        });
      }
    }

    const accountType = String(payload.accountType || '').toUpperCase();
    if (accountType !== 'UPI' && accountType !== 'BANK') {
      return sendError(res, {
        message: 'Refund account type must be either UPI or BANK.',
        statusCode: 400,
      });
    }

    let dataToSave;

    if (accountType === 'UPI') {
      const upiId = String(payload.upiId || '').trim().toLowerCase();
      if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(upiId)) {
        return sendError(res, {
          message: 'Please enter a valid UPI ID (e.g. name@okicici).',
          statusCode: 400,
        });
      }

      dataToSave = {
        accountType: 'UPI',
        upiId,
        accountHolderName: null,
        encryptedAccountNumber: null,
        maskedAccountNumber: null,
        ifscCode: null,
        bankName: null,
      };
    } else {
      const accountHolderName = String(payload.accountHolderName || '').trim();
      const accountNumber = String(payload.accountNumber || '').replace(/\s+/g, '');
      const confirmAccountNumber = String(payload.confirmAccountNumber || '').replace(/\s+/g, '');
      const ifscCode = String(payload.ifscCode || '').trim().toUpperCase();

      if (accountHolderName.length < 2) {
        return sendError(res, { message: 'Account holder name is required.', statusCode: 400 });
      }
      if (!/^\d{9,18}$/.test(accountNumber)) {
        return sendError(res, {
          message: 'Bank account number must be 9 to 18 digits.',
          statusCode: 400,
        });
      }
      if (accountNumber !== confirmAccountNumber) {
        return sendError(res, {
          message: 'Account numbers do not match. Please enter your account number twice identically.',
          statusCode: 400,
        });
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode)) {
        return sendError(res, {
          message: 'Please enter a valid 11-character IFSC code (e.g. HDFC0001234).',
          statusCode: 400,
        });
      }

      const detectedBank = resolveBankFromIfsc(ifscCode);
      const bankName = String(payload.bankName || '').trim() || detectedBank;

      dataToSave = {
        accountType: 'BANK',
        upiId: null,
        accountHolderName,
        encryptedAccountNumber: encryptSecret(accountNumber),
        maskedAccountNumber: maskAccountNumber(accountNumber),
        ifscCode,
        bankName,
      };
    }

    const saved = await prisma.refundAccount.upsert({
      where: { customerId: req.customer.id },
      update: dataToSave,
      create: {
        customerId: req.customer.id,
        ...dataToSave,
      },
    });

    return sendSuccess(res, {
      message: 'Refund account saved securely.',
      data: { refundAccount: formatSafeRefundAccount(saved) },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteRefundAccount = async (req, res, next) => {
  try {
    await prisma.refundAccount.deleteMany({
      where: { customerId: req.customer.id },
    });

    return sendSuccess(res, { message: 'Refund account removed.' });
  } catch (error) {
    next(error);
  }
};

export const lookupIfscBank = async (req, res, next) => {
  try {
    const code = String(req.params.ifsc || '').trim().toUpperCase();
    const bankName = resolveBankFromIfsc(code);
    if (!bankName) {
      return sendError(res, {
        message: 'Invalid IFSC format. Expected 11 characters (e.g. SBIN0001234).',
        statusCode: 400,
      });
    }

    return sendSuccess(res, {
      data: { ifscCode: code, bankName },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// 5. NOTIFICATION SETTINGS & ACCOUNT DELETION
// =========================================================================

export const updateAccountSettings = async (req, res, next) => {
  try {
    const data = {};
    if (typeof req.body.notifyEmailOrders === 'boolean') {
      data.notifyEmailOrders = req.body.notifyEmailOrders;
    }
    if (typeof req.body.notifySmsOrders === 'boolean') {
      data.notifySmsOrders = req.body.notifySmsOrders;
    }
    if (typeof req.body.notifyOffers === 'boolean') {
      data.notifyOffers = req.body.notifyOffers;
    }

    const updated = await prisma.customer.update({
      where: { id: req.customer.id },
      data,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        gender: true,
        profilePhoto: true,
        notifyEmailOrders: true,
        notifySmsOrders: true,
        notifyOffers: true,
        address: true,
        city: true,
        state: true,
        pincode: true,
        lastLoginAt: true,
      },
    });

    return sendSuccess(res, {
      message: 'Preferences updated.',
      data: { customer: updated },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteCustomerAccount = async (req, res, next) => {
  try {
    const { password, confirmation } = req.body || {};

    const customer = await prisma.customer.findUnique({
      where: { id: req.customer.id },
      select: { id: true, passwordHash: true },
    });

    if (!customer) {
      return sendError(res, { message: 'Account not found.', statusCode: 404 });
    }

    if (customer.passwordHash) {
      if (!password) {
        return sendError(res, {
          message: 'Please enter your current password to confirm account deletion.',
          statusCode: 400,
        });
      }
      const isValid = await bcrypt.compare(String(password), customer.passwordHash);
      if (!isValid) {
        return sendError(res, { message: 'Incorrect password.', statusCode: 400 });
      }
    } else if (String(confirmation || '').trim().toUpperCase() !== 'DELETE') {
      return sendError(res, {
        message: 'Please type DELETE to confirm account deletion.',
        statusCode: 400,
      });
    }

    await prisma.customer.delete({ where: { id: req.customer.id } });

    res.clearCookie('customer_token', {
      httpOnly: true,
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
      secure: process.env.NODE_ENV === 'production',
    });

    return sendSuccess(res, {
      message: 'Your account has been permanently deleted.',
    });
  } catch (error) {
    next(error);
  }
};
