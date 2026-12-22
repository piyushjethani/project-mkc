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
import { syncOrderLiveTracking } from '../services/courier.service.js';
import { isNimbusPostConfigured } from '../services/nimbuspost.service.js';
import {
  ensureEligibleOrderInvoice,
  streamInvoiceDocumentPdf,
} from './invoice.controller.js';
import { getOrInitStoreSettings } from '../services/invoice.service.js';
import { serializeCreditNoteForApi, serializeInvoiceForApi } from '../services/invoice.service.js';
import { computeDiscountedPrice } from '../utils/pricing.js';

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

const buildOrderTrackingSteps = (order) => {
  const status = String(order?.status || 'NEW').toUpperCase();
  const ship = String(order?.shipmentStatus || '').toUpperCase();

  const steps = [
    { key: 'CONFIRMED', label: 'Order Confirmed' },
    { key: 'PICKED_UP', label: 'Picked Up' },
    { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
    { key: 'DELIVERED', label: 'Delivered' },
  ];

  let exceptionState = null;
  if (ship.includes('RTO_DELIVERED') || ship.includes('RETURNED')) {
    exceptionState = 'RETURNED';
  } else if (
    status === 'CANCELLED' &&
    order?.cancellation?.refundStatus &&
    ['INITIATED', 'COMPLETED'].includes(order.cancellation.refundStatus)
  ) {
    exceptionState = 'REFUNDED';
  } else if (status === 'CANCELLED') {
    exceptionState = 'CANCELLED';
  } else if (ship.includes('FAILED') || ship.includes('UNDELIVERED') || ship.includes('RTO')) {
    exceptionState = 'DELIVERY_FAILED';
  }

  let currentIndex = 0;
  if (status === 'DELIVERED' || ship === 'DELIVERED') {
    currentIndex = 3;
  } else if (ship.includes('OUT_FOR_DELIVERY') || ship.includes('OUT FOR DELIVERY') || ship === 'OFD') {
    currentIndex = 2;
  } else if (
    status === 'DISPATCHED' ||
    ship.includes('PICKED_UP') ||
    ship.includes('PICKED UP') ||
    ship.includes('IN_TRANSIT') ||
    ship === 'TRANSIT' ||
    ship.includes('SHIPPED') ||
    Boolean(order?.pickedUpAt)
  ) {
    currentIndex = 1;
  }

  // Never show future steps as completed on cancelled/failed exceptions
  const history = Array.isArray(order?.statusHistory) ? order.statusHistory : [];
  if (exceptionState) {
    const maxHistoricalStatus = history.reduce((acc, ev) => {
      const s = String(ev.status || '').toUpperCase();
      const ec = String(ev.eventCode || '').toUpperCase();
      if (s === 'DELIVERED' || ec === 'DELIVERED') return Math.max(acc, 3);
      if (ec.includes('OUT_FOR_DELIVERY')) return Math.max(acc, 2);
      if (s === 'DISPATCHED' || ec.includes('PICKED_UP') || ec.includes('IN_TRANSIT')) {
        return Math.max(acc, 1);
      }
      return acc;
    }, 0);
    currentIndex = maxHistoricalStatus;
  }

  return {
    exceptionState,
    currentIndex,
    steps: steps.map((step, idx) => ({
      ...step,
      completed: exceptionState ? idx <= currentIndex : idx < currentIndex || (status === 'DELIVERED' && idx === 3),
      current: !exceptionState && idx === currentIndex && status !== 'DELIVERED',
      upcoming: idx > currentIndex,
    })),
  };
};

const buildSixStageOrderTimeline = (order) => {
  const status = String(order?.status || 'NEW').toUpperCase();
  const ship = String(order?.shipmentStatus || '').toUpperCase();

  const stages = [
    { key: 'PLACED', label: 'Order Placed' },
    { key: 'CONFIRMED', label: 'Order Confirmed' },
    { key: 'PROCESSING', label: 'Processing' },
    { key: 'SHIPPED', label: 'Shipped' },
    { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
    { key: 'DELIVERED', label: 'Delivered' },
  ];

  let exceptionState = null;
  if (ship.includes('RTO_DELIVERED') || ship.includes('RETURNED')) {
    exceptionState = 'RETURNED';
  } else if (
    status === 'CANCELLED' &&
    order?.cancellation?.refundStatus &&
    ['INITIATED', 'COMPLETED'].includes(order.cancellation.refundStatus)
  ) {
    exceptionState = 'REFUNDED';
  } else if (status === 'CANCELLED') {
    exceptionState = 'CANCELLED';
  } else if (ship.includes('FAILED') || ship.includes('UNDELIVERED') || ship.includes('RTO')) {
    exceptionState = 'DELIVERY_FAILED';
  }

  let reachedIndex = 0; // Order Placed is always reached once order exists
  if (status === 'DELIVERED' || ship === 'DELIVERED') {
    reachedIndex = 5;
  } else if (ship.includes('OUT_FOR_DELIVERY') || ship.includes('OUT FOR DELIVERY') || ship === 'OFD') {
    reachedIndex = 4;
  } else if (
    status === 'DISPATCHED' ||
    ship.includes('PICKED_UP') ||
    ship.includes('PICKED UP') ||
    ship.includes('IN_TRANSIT') ||
    ship === 'TRANSIT' ||
    ship.includes('SHIPPED') ||
    Boolean(order?.pickedUpAt)
  ) {
    reachedIndex = 3;
  } else if (status === 'PROCESSING') {
    reachedIndex = 2;
  } else if (status === 'CONFIRMED') {
    reachedIndex = 1;
  }

  const history = Array.isArray(order?.statusHistory) ? order.statusHistory : [];
  if (exceptionState) {
    const maxHistorical = history.reduce((acc, ev) => {
      const s = String(ev.status || '').toUpperCase();
      const ec = String(ev.eventCode || '').toUpperCase();
      if (s === 'DELIVERED' || ec === 'DELIVERED') return Math.max(acc, 5);
      if (ec.includes('OUT_FOR_DELIVERY') || ec === 'OFD') return Math.max(acc, 4);
      if (s === 'DISPATCHED' || ec.includes('PICKED_UP') || ec.includes('IN_TRANSIT') || ec.includes('SHIPPED')) {
        return Math.max(acc, 3);
      }
      if (s === 'PROCESSING') return Math.max(acc, 2);
      if (s === 'CONFIRMED') return Math.max(acc, 1);
      return acc;
    }, 0);
    reachedIndex = maxHistorical;
  }

  const timestampForStage = (key) => {
    if (key === 'PLACED') return order?.createdAt || null;
    if (key === 'DELIVERED') return order?.deliveredAt || null;
    const match = history.find((ev) => {
      const s = String(ev.status || '').toUpperCase();
      const ec = String(ev.eventCode || '').toUpperCase();
      if (key === 'CONFIRMED') return s === 'CONFIRMED' || ec === 'CONFIRMED';
      if (key === 'PROCESSING') return s === 'PROCESSING' || ec === 'PROCESSING';
      if (key === 'SHIPPED') {
        return s === 'DISPATCHED' || ec.includes('PICKED_UP') || ec.includes('IN_TRANSIT') || ec.includes('SHIPPED');
      }
      if (key === 'OUT_FOR_DELIVERY') return ec.includes('OUT_FOR_DELIVERY') || ec === 'OFD';
      return false;
    });
    if (match) return match.eventTimestamp || match.createdAt || null;
    if (key === 'SHIPPED' && order?.pickedUpAt) return order.pickedUpAt;
    return null;
  };

  return {
    exceptionState,
    currentIndex: reachedIndex,
    stages: stages.map((st, idx) => ({
      ...st,
      completed: exceptionState ? idx <= reachedIndex : idx <= reachedIndex,
      current: !exceptionState && idx === reachedIndex && status !== 'DELIVERED',
      upcoming: idx > reachedIndex,
      timestamp: idx <= reachedIndex ? timestampForStage(st.key) : null,
    })),
  };
};

const formatOrderPayload = (order) => {
  const trackingSummary = buildOrderTrackingSteps(order);
  const sixStageSummary = buildSixStageOrderTimeline(order);
  const taxTotal =
    order.invoice?.gstTotalPaise !== undefined && order.invoice?.gstTotalPaise !== null
      ? Number(order.invoice.gstTotalPaise) / 100
      : null;

  const combinedHistory = [
    ...(order.statusHistory || []).map((ev) => ({
      id: ev.id,
      status: ev.status,
      description: ev.notes || ev.status,
      notes: ev.notes,
      location: ev.location || null,
      eventCode: ev.eventCode || null,
      source: ev.source || 'SYSTEM',
      eventTimestamp: ev.eventTimestamp || ev.createdAt,
      createdAt: ev.createdAt,
    })),
    ...(order.shipmentTrackingEvents || []).map((ev) => ({
      id: `np-${ev.id}`,
      status: ev.status || 'UPDATE',
      description: ev.courierRemarks || ev.status,
      notes: ev.courierRemarks || ev.status,
      location: ev.location || null,
      eventCode: ev.status || null,
      source: 'NIMBUSPOST',
      eventTimestamp: ev.eventDate || ev.createdAt,
      createdAt: ev.createdAt,
    })),
  ].sort(
    (a, b) =>
      new Date(b.eventTimestamp || b.createdAt).getTime() -
      new Date(a.eventTimestamp || a.createdAt).getTime()
  );

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail,
    shippingAddress: order.shippingAddress,
    billingAddress: order.billingAddress || order.shippingAddress,
    city: order.city,
    state: order.state,
    pincode: order.pincode,
    customerGstin: order.customerGstin || null,
    notes: order.notes,
    subtotal: Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    deliveryCharge: Number(order.deliveryCharge),
    shippingSettingsSnapshot: order.shippingSettingsSnapshot || null,
    taxTotal,
    total: Number(order.total),
    couponCode: order.couponCode,
    status: order.status,
    canCancel: false,
    canReorder: (order.items || []).some((item) => Boolean(item.variantId)),
    paymentMethod: order.paymentMethod || 'ONLINE',
    paymentStatus: order.paymentStatus || 'PENDING',
    razorpayOrderId: order.razorpayOrderId || null,
    razorpayPaymentId: order.razorpayPaymentId || null,
    courier: order.shipment?.courierName || order.courier,
    trackingNumber: order.shipment?.awbNumber || order.trackingNumber,
    trackingUrl: order.shipment?.trackingUrl || order.trackingUrl,
    shipmentId: order.shipment?.nimbuspostShipmentId || order.shipmentId || null,
    awbCode: order.shipment?.awbNumber || order.awbCode,
    shipmentStatus: order.shipment?.shipmentStatus || order.shipmentStatus,
    pickupStatus: order.shipment?.pickupStatus || null,
    ndrStatus: order.shipment?.ndrStatus || null,
    ndrReason: order.shipment?.ndrReason || null,
    isRto: Boolean(order.shipment?.isRto),
    estimatedDelivery: order.estimatedDelivery,
    pickedUpAt: order.pickedUpAt,
    deliveredAt: order.deliveredAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    trackingSteps: trackingSummary.steps,
    orderTimelineStages: sixStageSummary.stages,
    exceptionState: trackingSummary.exceptionState,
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
      hsnCode: item.hsnCode,
      gstRate: Number(item.gstRate ?? 5),
      unitPrice: Number(item.unitPrice),
      quantity: item.quantity,
      subtotal: Number(item.subtotal),
    })),
    statusHistory: combinedHistory,
    cancellation: order.cancellation || null,
    invoice: order.invoice
      ? {
          id: order.invoice.id,
          invoiceNumber: order.invoice.invoiceNumber,
          invoiceDate: order.invoice.invoiceDate,
          emailStatus: order.invoice.emailStatus,
          emailSentAt: order.invoice.emailSentAt,
          gstTotal: taxTotal,
          taxSummary: order.invoice.taxSummary || null,
        }
      : null,
    creditNote: order.creditNotes?.[0]
      ? {
          id: order.creditNotes[0].id,
          creditNoteNumber: order.creditNotes[0].creditNoteNumber,
          issuedAt: order.creditNotes[0].issuedAt,
        }
      : null,
  };
};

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

const CUSTOMER_ORDER_INCLUDE = {
  items: {
    include: {
      product: { select: { slug: true } },
    },
  },
  statusHistory: { orderBy: { createdAt: 'asc' } },
  shipment: true,
  shipmentTrackingEvents: { orderBy: { eventDate: 'asc' } },
  cancellation: true,
  invoice: {
    select: {
      id: true,
      invoiceNumber: true,
      invoiceDate: true,
      emailStatus: true,
      emailSentAt: true,
      gstTotalPaise: true,
      taxSummary: true,
    },
  },
  creditNotes: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: { id: true, creditNoteNumber: true, issuedAt: true },
  },
};

const getCustomerOwnershipWhere = (customer) => {
  const clauses = [{ customerId: customer.id }];
  if (customer.phone) {
    // Phone is only a fallback for guest orders that were never linked to a customer account.
    clauses.push({ AND: [{ customerId: null }, { customerPhone: customer.phone }] });
  }
  return { OR: clauses };
};

const findCustomerOwnedOrder = async (customer, orderRef, include = CUSTOMER_ORDER_INCLUDE) => {
  const ref = String(orderRef || '').trim();
  if (!ref) return null;
  return prisma.order.findFirst({
    where: {
      AND: [
        getCustomerOwnershipWhere(customer),
        { OR: [{ id: ref }, { orderNumber: ref }] },
      ],
    },
    include,
  });
};

const buildOrderFilterClause = (filterKey) => {
  const f = String(filterKey || 'all').toLowerCase();
  if (f === 'active') {
    return { status: { in: ['NEW', 'CONFIRMED', 'PROCESSING', 'DISPATCHED'] } };
  }
  if (f === 'pending') {
    return { status: 'NEW' };
  }
  if (f === 'confirmed') {
    return { status: 'CONFIRMED' };
  }
  if (f === 'processing') {
    return { status: 'PROCESSING' };
  }
  if (f === 'shipped') {
    return {
      status: 'DISPATCHED',
      NOT: {
        OR: [
          { shipmentStatus: { contains: 'OUT_FOR_DELIVERY' } },
          { shipmentStatus: { contains: 'OUT FOR DELIVERY' } },
          { shipmentStatus: 'OFD' },
        ],
      },
    };
  }
  if (f === 'out_for_delivery' || f === 'out-for-delivery') {
    return {
      status: 'DISPATCHED',
      OR: [
        { shipmentStatus: { contains: 'OUT_FOR_DELIVERY' } },
        { shipmentStatus: { contains: 'OUT FOR DELIVERY' } },
        { shipmentStatus: 'OFD' },
      ],
    };
  }
  if (f === 'delivered') {
    return { status: 'DELIVERED' };
  }
  if (f === 'cancelled') {
    return { status: 'CANCELLED' };
  }
  if (f === 'returned') {
    return {
      OR: [
        { shipmentStatus: { contains: 'RTO' } },
        { shipmentStatus: { contains: 'RETURN' } },
        { shipment: { isRto: true } },
      ],
    };
  }
  if (f === 'refunded') {
    return {
      OR: [
        { paymentStatus: 'REFUNDED' },
        { cancellation: { refundStatus: { in: ['INITIATED', 'COMPLETED'] } } },
        { creditNotes: { some: {} } },
      ],
    };
  }
  if (f === 'returned_refunded') {
    return {
      OR: [
        { shipmentStatus: { contains: 'RTO' } },
        { shipmentStatus: { contains: 'RETURN' } },
        { cancellation: { refundStatus: { in: ['INITIATED', 'COMPLETED'] } } },
        { creditNotes: { some: {} } },
      ],
    };
  }
  return null;
};

export const getCustomerOrders = async (req, res, next) => {
  try {
    const {
      filter = 'all',
      status = '',
      search = '',
      dateFilter = 'all',
      fromDate = '',
      toDate = '',
      sort = 'newest',
      page = '1',
      limit = '10',
    } = req.query;

    const baseOwnership = getCustomerOwnershipWhere(req.customer);
    const where = { AND: [baseOwnership] };

    const activeFilterClause = buildOrderFilterClause(status || filter);
    if (activeFilterClause) {
      where.AND.push(activeFilterClause);
    }

    const cleanSearch = String(search || '').trim();
    if (cleanSearch) {
      where.AND.push({
        OR: [
          { orderNumber: { contains: cleanSearch } },
          { items: { some: { productName: { contains: cleanSearch } } } },
        ],
      });
    }

    // Date filtering
    const cleanDateFilter = String(dateFilter || 'all').trim().toLowerCase();
    if (cleanDateFilter === '30d') {
      const start = new Date();
      start.setDate(start.getDate() - 30);
      where.AND.push({ createdAt: { gte: start } });
    } else if (cleanDateFilter === '3m') {
      const start = new Date();
      start.setMonth(start.getMonth() - 3);
      where.AND.push({ createdAt: { gte: start } });
    } else if (cleanDateFilter === '6m') {
      const start = new Date();
      start.setMonth(start.getMonth() - 6);
      where.AND.push({ createdAt: { gte: start } });
    } else if (/^\d{4}$/.test(cleanDateFilter)) {
      const yr = Number(cleanDateFilter);
      where.AND.push({
        createdAt: {
          gte: new Date(Date.UTC(yr, 0, 1, 0, 0, 0)),
          lt: new Date(Date.UTC(yr + 1, 0, 1, 0, 0, 0)),
        },
      });
    } else if (fromDate || toDate) {
      const range = {};
      if (fromDate) {
        const d = new Date(fromDate);
        if (!Number.isNaN(d.getTime())) range.gte = d;
      }
      if (toDate) {
        const d = new Date(toDate);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          range.lte = d;
        }
      }
      if (Object.keys(range).length > 0) {
        where.AND.push({ createdAt: range });
      }
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;
    const orderDirection = String(sort).toLowerCase() === 'oldest' ? 'asc' : 'desc';

    const [
      total,
      orders,
      allCount,
      activeCount,
      pendingCount,
      confirmedCount,
      processingCount,
      shippedCount,
      ofdCount,
      deliveredCount,
      cancelledCount,
      returnedCount,
      refundedCount,
    ] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { createdAt: orderDirection },
        skip,
        take: limitNum,
        include: CUSTOMER_ORDER_INCLUDE,
      }),
      prisma.order.count({ where: baseOwnership }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('active')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('pending')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('confirmed')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('processing')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('shipped')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('out_for_delivery')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('delivered')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('cancelled')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('returned')] } }),
      prisma.order.count({ where: { AND: [baseOwnership, buildOrderFilterClause('refunded')] } }),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limitNum));

    return sendSuccess(res, {
      data: {
        orders: orders.map(formatOrderPayload),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages,
          hasMore: pageNum < totalPages,
        },
        counts: {
          all: allCount,
          active: activeCount,
          pending: pendingCount,
          confirmed: confirmedCount,
          processing: processingCount,
          shipped: shippedCount,
          out_for_delivery: ofdCount,
          delivered: deliveredCount,
          cancelled: cancelledCount,
          returned: returnedCount,
          refunded: refundedCount,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerOrderDetail = async (req, res, next) => {
  try {
    const orderRef = req.params.orderId || req.params.orderNumber;
    const order = await findCustomerOwnedOrder(req.customer, orderRef);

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

export const getCustomerOrderTracking = async (req, res, next) => {
  try {
    const orderRef = req.params.orderId || req.params.orderNumber;
    const shouldRefresh = req.query.refresh !== '0';
    let order = await findCustomerOwnedOrder(req.customer, orderRef);

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    let syncResult = {
      synced: false,
      configured: Boolean(isNimbusPostConfigured()),
      liveTrackingAvailable: false,
      message: 'Showing stored order tracking history.',
    };

    if (shouldRefresh && order.status !== 'CANCELLED') {
      syncResult = await syncOrderLiveTracking(order);
      if (syncResult.synced) {
        order = (await findCustomerOwnedOrder(req.customer, order.id)) || order;
      }
    }

    const formatted = formatOrderPayload(order);

    return sendSuccess(res, {
      data: {
        orderId: formatted.id,
        orderNumber: formatted.orderNumber,
        status: formatted.status,
        shipmentStatus: formatted.shipmentStatus,
        courier: formatted.courier,
        trackingNumber: formatted.trackingNumber,
        awbCode: formatted.awbCode,
        shipmentId: formatted.shipmentId,
        trackingUrl: formatted.trackingUrl,
        estimatedDelivery: formatted.estimatedDelivery,
        pickedUpAt: formatted.pickedUpAt,
        deliveredAt: formatted.deliveredAt,
        trackingSteps: formatted.trackingSteps,
        orderTimelineStages: formatted.orderTimelineStages,
        exceptionState: formatted.exceptionState,
        trackingHistory: formatted.statusHistory,
        trackingMeta: syncResult,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getCustomerOrderInvoiceEndpoint = async (req, res, next) => {
  try {
    const orderRef = req.params.orderId || req.params.orderNumber;
    const order = await findCustomerOwnedOrder(req.customer, orderRef, {
      items: { include: { product: { include: { category: true } } } },
      invoice: true,
      creditNotes: { orderBy: { createdAt: 'desc' }, take: 1 },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const invoice = await ensureEligibleOrderInvoice(order);
    if (!invoice) {
      return sendError(res, {
        message: 'Invoice becomes available once your order is confirmed.',
        statusCode: 404,
      });
    }

    if (req.query.download === '1' || req.query.download === 'true') {
      const fullInvoice = await prisma.invoice.findUnique({
        where: { id: invoice.id },
        include: {
          order: true,
          creditNotes: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      return streamInvoiceDocumentPdf({ req, res, invoice: fullInvoice });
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

export const reorderCustomerOrder = async (req, res, next) => {
  try {
    const orderRef = req.params.orderId || req.params.orderNumber;
    const order = await findCustomerOwnedOrder(req.customer, orderRef, {
      items: true,
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    let cart = await prisma.cart.findUnique({
      where: { customerId: req.customer.id },
      include: { items: true },
    });
    if (!cart) {
      const cartToken = `cust-${req.customer.id}-${Date.now()}`;
      cart = await prisma.cart.create({
        data: { cartToken, customerId: req.customer.id },
        include: { items: true },
      });
    }

    const addedItems = [];
    const unavailableItems = [];

    for (const orderItem of order.items || []) {
      if (!orderItem.variantId) {
        unavailableItems.push({
          productName: orderItem.productName,
          reason: 'Variant is no longer cataloged.',
        });
        continue;
      }

      const variant = await prisma.productVariant.findUnique({
        where: { id: orderItem.variantId },
        include: {
          product: {
            include: {
              images: { where: { isPrimary: true }, take: 1 },
            },
          },
          color: true,
          size: true,
        },
      });

      if (
        !variant ||
        !variant.product ||
        variant.product.deletedAt ||
        variant.product.status !== 'PUBLISHED' ||
        variant.stock <= 0
      ) {
        unavailableItems.push({
          productName: orderItem.productName,
          sizeName: orderItem.sizeName,
          colorName: orderItem.colorName,
          reason: 'Currently out of stock or unavailable.',
        });
        continue;
      }

      const existingCartItem = cart.items.find((ci) => ci.variantId === variant.id);
      const desiredQty = (existingCartItem?.quantity || 0) + (orderItem.quantity || 1);
      const finalQty = Math.min(desiredQty, variant.stock);

      if (existingCartItem) {
        await prisma.cartItem.update({
          where: { id: existingCartItem.id },
          data: { quantity: finalQty },
        });
      } else {
        await prisma.cartItem.create({
          data: {
            cartId: cart.id,
            productId: variant.productId,
            variantId: variant.id,
            quantity: finalQty,
          },
        });
      }

      addedItems.push({
        productId: variant.productId,
        variantId: variant.id,
        productName: variant.product.name,
        colorName: variant.color?.name || orderItem.colorName,
        sizeName: variant.size?.name || orderItem.sizeName,
        quantity: orderItem.quantity || 1,
        unitPrice: computeDiscountedPrice(
          variant.priceOverride
            ? Number(variant.priceOverride)
            : Number(variant.product.basePrice),
          variant.product.discountType,
          variant.product.discountValue
        ),
        image: variant.product.images?.[0]?.url || orderItem.productImage || null,
      });
    }

    const updatedCartItems = await prisma.cartItem.findMany({
      where: { cartId: cart.id },
    });
    const cartCount = updatedCartItems.reduce((sum, ci) => sum + ci.quantity, 0);

    return sendSuccess(res, {
      message:
        addedItems.length > 0
          ? `Added ${addedItems.length} item(s) from #${order.orderNumber} to your bag.`
          : 'None of the items from this order are currently in stock.',
      data: {
        orderNumber: order.orderNumber,
        addedCount: addedItems.length,
        addedItems,
        unavailableItems,
        cartCount,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const cancelCustomerOrder = async (req, res, next) => {
  return cancelCustomerOrderLegacy(req, res, next);
};

export const cancelCustomerOrderLegacy = async (req, res, next) => {
  try {
    const orderRef = req.params.orderId || req.params.orderNumber;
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

    const order = await findCustomerOwnedOrder(req.customer, orderRef, {
      items: true,
      cancellation: true,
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
          source: 'CUSTOMER',
          eventTimestamp: new Date(),
          notes: `Cancelled by customer · Reason: ${cleanReason}${cleanComment ? ` (${cleanComment})` : ''}`,
        },
      });

      return tx.order.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          shipmentStatus: 'CANCELLED',
        },
        include: CUSTOMER_ORDER_INCLUDE,
      });
    });

    const restoredVariantIds = (order.items || []).map((i) => i.variantId).filter(Boolean);
    if (restoredVariantIds.length > 0) {
      import('../services/lowStockAlert.service.js')
        .then(({ evaluateLowStockForVariants }) => evaluateLowStockForVariants(restoredVariantIds))
        .catch((err) => console.warn('[LowStockAlert] Customer cancel hook error:', err?.message));
    }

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
        showDiscountOnScreen: p.showDiscountOnScreen !== false,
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
    const body = req.body || {};
    const data = {};
    if (typeof body.notifyEmailOrders === 'boolean') {
      data.notifyEmailOrders = body.notifyEmailOrders;
    }
    if (typeof body.notifySmsOrders === 'boolean') {
      data.notifySmsOrders = body.notifySmsOrders;
    }

    const granularEmailKeys = [
      'notifyEmailNewProduct',
      'notifyEmailNewOffer',
      'notifyEmailPromo',
    ];
    const granularWhatsappKeys = [
      'notifyWhatsappNewProduct',
      'notifyWhatsappNewOffer',
      'notifyWhatsappPromo',
    ];

    for (const key of [...granularEmailKeys, ...granularWhatsappKeys]) {
      if (typeof body[key] === 'boolean') {
        data[key] = body[key];
      }
    }

    if (typeof body.notifyOffers === 'boolean') {
      data.notifyOffers = body.notifyOffers;
      // Only cascade legacy switch if granular email toggles were not explicitly provided
      const hasGranular = granularEmailKeys.some((k) => typeof body[k] === 'boolean');
      if (!hasGranular) {
        data.notifyEmailNewProduct = body.notifyOffers;
        data.notifyEmailNewOffer = body.notifyOffers;
        data.notifyEmailPromo = body.notifyOffers;
      }
    }

    if (body.whatsappNumber !== undefined) {
      const cleanWa = String(body.whatsappNumber || '').replace(/\D/g, '');
      if (body.whatsappNumber && cleanWa.length < 10) {
        return sendError(res, {
          message: 'Please provide a valid 10-digit or international WhatsApp number.',
          statusCode: 400,
        });
      }
      data.whatsappNumber = body.whatsappNumber ? String(body.whatsappNumber).trim() : null;
    }

    const now = new Date();
    if (
      data.notifyEmailNewProduct === true ||
      data.notifyEmailNewOffer === true ||
      data.notifyEmailPromo === true
    ) {
      data.emailUnsubscribedAt = null;
      data.notifyOffers = true;
      data.emailConsentAt = now;
      data.consentSource = 'CUSTOMER_SETTINGS';
    } else if (
      data.notifyEmailNewProduct === false ||
      data.notifyEmailNewOffer === false ||
      data.notifyEmailPromo === false
    ) {
      data.consentSource = 'CUSTOMER_SETTINGS';
    }

    if (
      data.notifyWhatsappNewProduct === true ||
      data.notifyWhatsappNewOffer === true ||
      data.notifyWhatsappPromo === true
    ) {
      data.whatsappOptOutAt = null;
      data.whatsappConsentAt = now;
      data.consentSource = 'CUSTOMER_SETTINGS';
    } else if (
      data.notifyWhatsappNewProduct === false ||
      data.notifyWhatsappNewOffer === false ||
      data.notifyWhatsappPromo === false
    ) {
      data.consentSource = 'CUSTOMER_SETTINGS';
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
        whatsappNumber: true,
        notifyEmailNewProduct: true,
        notifyEmailNewOffer: true,
        notifyEmailPromo: true,
        notifyWhatsappNewProduct: true,
        notifyWhatsappNewOffer: true,
        notifyWhatsappPromo: true,
        emailUnsubscribedAt: true,
        whatsappOptOutAt: true,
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
