import { Prisma } from '@prisma/client';
import prisma from '../config/prisma.js';
import { calculateCouponDiscount } from '../services/coupon.service.js';
import { sendOrderEmails } from '../services/email.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { AppError } from '../middleware/errorHandler.js';
import { createRazorpayOrder } from '../services/razorpay.service.js';
import {
  checkPincodeServiceability,
  createShipmentForOrder,
  processCourierWebhook,
} from '../services/courier.service.js';
import { triggerAsyncInvoicePipeline } from '../services/invoiceWorker.js';
import { generateCreditNoteForOrder } from '../services/invoice.service.js';
import { computeDiscountedPrice } from '../utils/pricing.js';
import {
  calculateCustomerDeliveryCharge,
  normalizeShippingSettings,
} from '../services/deliveryCharge.service.js';

/**
 * Generate human-friendly unique order number e.g. MC-2026-000105.
 * Uses the highest existing sequence for the current year instead of count()
 * so deleted or non-contiguous orders never cause Order_orderNumber_key collisions.
 */
async function generateOrderNumber(client = prisma, offset = 0) {
  const currentYear = new Date().getFullYear();
  const prefix = `MC-${currentYear}-`;
  const existing = await client.order.findMany({
    where: { orderNumber: { startsWith: prefix } },
    select: { orderNumber: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const suffix = row.orderNumber.slice(prefix.length);
    if (/^\d+$/.test(suffix)) {
      const seq = Number(suffix);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  const nextSeq = (maxSeq + 1 + offset).toString().padStart(6, '0');
  return `${prefix}${nextSeq}`;
}

export const isAllowedOnlinePaymentMethod = (method, option) => {
  const m = method ? String(method).trim().toUpperCase() : 'ONLINE';
  const o = option ? String(option).trim().toLowerCase() : null;
  if (m === 'COD' || m === 'CASH_ON_DELIVERY' || o === 'cod' || o === 'cash_on_delivery') {
    return false;
  }
  return [
    'ONLINE',
    'RAZORPAY',
    'UPI',
    'CARD',
    'CREDIT_CARD',
    'DEBIT_CARD',
    'NETBANKING',
    'WALLET',
    'EMI',
    'PAYLATER',
  ].includes(m);
};

/**
 * Validate cart items, coupon, PIN serviceability, and server-side totals WITHOUT creating an Order or mutating stock.
 */
export async function validateCheckoutDraft({
  customerName,
  customerPhone,
  customerEmail,
  shippingAddress,
  city,
  state,
  pincode,
  notes,
  couponCode,
  selectedCourierId = null,
  items,
}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('Your order must contain at least one item.', 400);
  }

  const settings = await prisma.shopSettings.findUnique({
    where: { id: 'default' },
  });

  const whatsappBoutiqueNumber = settings?.whatsappNumber || '+91 98293 56967';

  let computedSubtotal = 0;
  const normalizedItems = [];
  const shippingItems = [];

  for (const item of items) {
    const variant = await prisma.productVariant.findUnique({
      where: { id: item.variantId },
      include: {
        product: {
          include: {
            images: { orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }], take: 25 },
            category: { select: { hsnCode: true, gstRate: true } },
          },
        },
        color: true,
        size: true,
      },
    });

    if (!variant || variant.product.deletedAt || variant.product.status !== 'PUBLISHED') {
      throw new AppError(`The item "${item.name || 'Selected product'}" is no longer available.`, 400);
    }

    const requestedQty = parseInt(item.quantity, 10) || 1;
    if (requestedQty <= 0) {
      throw new AppError(`Invalid quantity for "${variant.product.name}".`, 400);
    }

    if (variant.stock < requestedQty) {
      throw new AppError(
        `Insufficient stock for "${variant.product.name}" in size ${variant.size.name}. Only ${variant.stock} available.`,
        400
      );
    }

    const rawUnitPrice = variant.priceOverride
      ? Number(variant.priceOverride)
      : Number(variant.product.basePrice);
    const unitPrice = computeDiscountedPrice(
      rawUnitPrice,
      variant.product.discountType,
      variant.product.discountValue
    );

    computedSubtotal += unitPrice * requestedQty;
    normalizedItems.push({
      variantId: variant.id,
      productId: variant.productId,
      quantity: requestedQty,
    });
    shippingItems.push({
      productId: variant.productId,
      variantId: variant.id,
      productName: variant.product.name,
      unitPrice,
      quantity: requestedQty,
      lineSubtotal: unitPrice * requestedQty,
      applyDeliveryCharge: variant.product.applyDeliveryCharge,
      freeDelivery: variant.product.freeDelivery,
    });
  }

  const serviceability = await checkPincodeServiceability({
    pincode,
    subtotal: computedSubtotal,
    paymentMethod: 'ONLINE',
    items: normalizedItems,
    courierId: selectedCourierId ? String(selectedCourierId) : null,
    source: 'ORDER',
  });

  if (!serviceability.serviceable) {
    throw new AppError(
      serviceability.message || `Delivery is not currently available for PIN code ${pincode}.`,
      400
    );
  }

  let discountAmount = 0;
  let validCouponCode = null;
  if (couponCode) {
    const couponRes = await calculateCouponDiscount({
      code: couponCode,
      subtotal: computedSubtotal,
      customerPhone,
    });
    if (couponRes.valid) {
      discountAmount = couponRes.discountAmount;
      validCouponCode = couponRes.coupon?.code || couponCode;
    }
  }

  const shippingSettings = normalizeShippingSettings(settings);
  const deliveryBreakdown = calculateCustomerDeliveryCharge({
    items: shippingItems,
    settings: shippingSettings,
    discountAmount,
  });
  const deliveryCharge = deliveryBreakdown.deliveryCharge;
  const computedTotal = deliveryBreakdown.totalPayable;

  return {
    customerName: customerName.trim(),
    customerPhone: customerPhone.trim(),
    customerEmail: customerEmail?.trim() || null,
    shippingAddress: shippingAddress.trim(),
    city: city.trim(),
    state: state.trim(),
    pincode: pincode.trim(),
    notes: notes?.trim() || null,
    couponCode: validCouponCode,
    selectedCourierId: serviceability.courierId || selectedCourierId || null,
    items: normalizedItems,
    subtotal: computedSubtotal,
    discountAmount,
    deliveryCharge,
    total: computedTotal,
    isFreeShipping: deliveryBreakdown.isFreeShipping,
    deliveryBreakdown,
    shippingSettingsSnapshot: deliveryBreakdown.snapshot,
    serviceability,
    whatsappBoutiqueNumber,
  };
}

/**
 * Atomically persist an Order in MySQL, decrement variant stock, increment soldCount, and log coupon usage.
 */
export async function persistOrderTransaction({
  customerName,
  customerPhone,
  customerEmail,
  shippingAddress,
  city,
  state,
  pincode,
  notes,
  couponCode,
  selectedCourierId = null,
  items,
  authenticatedCustomerId = null,
  status = 'NEW',
  paymentStatus = 'PENDING',
  razorpayOrderId = null,
  razorpayPaymentId = null,
  razorpaySignature = null,
  frozenDeliveryCharge = null,
  frozenDeliverySnapshot = null,
  internalNote = 'Online checkout order via Razorpay.',
  historyNote = 'Order placed via Razorpay online checkout.',
}) {
  const settings = await prisma.shopSettings.findUnique({
    where: { id: 'default' },
  });

  const serviceability = await checkPincodeServiceability({
    pincode,
    subtotal: 0,
    paymentMethod: 'ONLINE',
    items,
    courierId: selectedCourierId ? String(selectedCourierId) : null,
    source: 'ORDER',
  });

  if (!serviceability.serviceable) {
    throw new AppError(
      serviceability.message || `Delivery is not currently available for PIN code ${pincode}.`,
      400
    );
  }

  const whatsappBoutiqueNumber = settings?.whatsappNumber || '+91 98293 56967';

  let transactionResult;
  const maxOrderRetries = 3;
  for (let attempt = 0; attempt < maxOrderRetries; attempt++) {
    try {
      transactionResult = await prisma.$transaction(async (tx) => {
        const txSettings = await tx.shopSettings.findUnique({ where: { id: 'default' } });
        const shippingSettings = normalizeShippingSettings(txSettings || settings);
        let computedSubtotal = 0;
        const orderItemsData = [];
        const shippingItems = [];
        const stockUpdates = [];
        const soldUpdates = [];

        for (const item of items) {
          const variant = await tx.productVariant.findUnique({
            where: { id: item.variantId },
            include: {
              product: {
                include: {
                  images: { orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }], take: 25 },
                  category: { select: { hsnCode: true, gstRate: true } },
                },
              },
              color: true,
              size: true,
            },
          });

          if (!variant || variant.product.deletedAt || variant.product.status !== 'PUBLISHED') {
            throw new AppError(`The item "${item.name || 'Selected product'}" is no longer available.`, 400);
          }

          const requestedQty = parseInt(item.quantity, 10) || 1;
          if (requestedQty <= 0) {
            throw new AppError(`Invalid quantity for "${variant.product.name}".`, 400);
          }

          if (variant.stock < requestedQty) {
            throw new AppError(
              `Insufficient stock for "${variant.product.name}" in size ${variant.size.name}. Only ${variant.stock} available.`,
              400
            );
          }

          const rawUnitPrice = variant.priceOverride
            ? Number(variant.priceOverride)
            : Number(variant.product.basePrice);
          const unitPrice = computeDiscountedPrice(
            rawUnitPrice,
            variant.product.discountType,
            variant.product.discountValue
          );

          const lineSubtotal = unitPrice * requestedQty;
          computedSubtotal += lineSubtotal;

          shippingItems.push({
            productId: variant.productId,
            variantId: variant.id,
            productName: variant.product.name,
            unitPrice,
            quantity: requestedQty,
            lineSubtotal,
            applyDeliveryCharge: variant.product.applyDeliveryCharge,
            freeDelivery: variant.product.freeDelivery,
          });

          orderItemsData.push({
            productId: variant.productId,
            variantId: variant.id,
            productName: variant.product.name,
            productSku: variant.sku,
            colorName: variant.color.name,
            sizeName: variant.size.name,
            productImage:
              variant.product.images?.find((img) => img.colorId && img.colorId === variant.colorId)?.url ||
              variant.product.images?.[0]?.url ||
              null,
            hsnCode: variant.product.hsnCode || variant.product.category?.hsnCode || '6204',
            gstRate: Number(variant.product.gstRate ?? variant.product.category?.gstRate ?? 5),
            unitPrice,
            quantity: requestedQty,
            subtotal: lineSubtotal,
          });

          stockUpdates.push(
            tx.productVariant.update({
              where: { id: variant.id },
              data: { stock: { decrement: requestedQty } },
            })
          );

          soldUpdates.push(
            tx.product.update({
              where: { id: variant.productId },
              data: { soldCount: { increment: requestedQty } },
            })
          );
        }

        let discountAmount = 0;
        let couponRecord = null;
        if (couponCode) {
          const couponRes = await calculateCouponDiscount({
            code: couponCode,
            subtotal: computedSubtotal,
            customerPhone,
          });
          if (couponRes.valid) {
            discountAmount = couponRes.discountAmount;
            couponRecord = couponRes.coupon;
          }
        }

        const calculatedDelivery = calculateCustomerDeliveryCharge({
          items: shippingItems,
          settings: shippingSettings,
          discountAmount,
        });
        // When invoked from a server-signed Razorpay checkoutToken, honor the exact frozen
        // server-calculated delivery charge so order.total always matches the captured payment.
        const useFrozen =
          frozenDeliveryCharge !== null &&
          frozenDeliveryCharge !== undefined &&
          Number.isFinite(Number(frozenDeliveryCharge));
        const deliveryCharge = useFrozen
          ? Math.max(0, Number(frozenDeliveryCharge))
          : calculatedDelivery.deliveryCharge;
        const shippingSettingsSnapshot =
          useFrozen && frozenDeliverySnapshot
            ? frozenDeliverySnapshot
            : calculatedDelivery.snapshot;
        const computedTotal = Math.round(
          Math.max(0, computedSubtotal - discountAmount + deliveryCharge) * 100
        ) / 100;

        const cleanPhone = customerPhone.trim();
        let customer;
        if (authenticatedCustomerId) {
          customer = await tx.customer.update({
            where: { id: authenticatedCustomerId },
            data: {
              name: customerName.trim(),
              email: customerEmail?.trim() || undefined,
              address: shippingAddress.trim(),
              city: city.trim(),
              state: state.trim(),
              pincode: pincode.trim(),
            },
          });
        } else {
          customer = await tx.customer.upsert({
            where: { phone: cleanPhone },
            update: {
              name: customerName.trim(),
              email: customerEmail?.trim() || undefined,
              address: shippingAddress.trim(),
              city: city.trim(),
              state: state.trim(),
              pincode: pincode.trim(),
            },
            create: {
              name: customerName.trim(),
              phone: cleanPhone,
              email: customerEmail?.trim() || null,
              address: shippingAddress.trim(),
              city: city.trim(),
              state: state.trim(),
              pincode: pincode.trim(),
            },
          });
        }

        const orderNumber = await generateOrderNumber(tx, attempt);
        const wd = serviceability.weightDetails || null;
        const cb = serviceability.chargeBreakdown || null;
        const supportsShippingSnapshotCols = Boolean(prisma?.order?.fields?.pickupPincode);
        const snapshotPayload = {
          pickupPincode: serviceability.pickupPincode || null,
          courierId: serviceability.courierId || null,
          courierPartner: serviceability.courierPartner || null,
          estimatedDays: serviceability.estimatedDays || null,
          weightDetails: wd,
          chargeBreakdown: cb,
          liveRatesAvailable: Boolean(serviceability.liveRatesAvailable),
          rateCalculatedAt: serviceability.rateCalculatedAt || new Date(),
        };

        const order = await tx.order.create({
          data: {
            orderNumber,
            customerId: customer.id,
            customerName: customerName.trim(),
            customerPhone: cleanPhone,
            customerEmail: customerEmail?.trim() || customer.email || null,
            shippingAddress: shippingAddress.trim(),
            city: city.trim(),
            state: state.trim(),
            pincode: pincode.trim(),
            notes: notes?.trim() || null,
            subtotal: computedSubtotal,
            discountAmount,
            deliveryCharge,
            total: computedTotal,
            shippingSettingsSnapshot,
            couponCode: couponRecord ? couponRecord.code : null,
            couponId: couponRecord ? couponRecord.id : null,
            status,
            paymentMethod: 'ONLINE',
            paymentStatus,
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            courier: serviceability.courierPartner || null,
            estimatedDelivery: serviceability.estimatedDelivery || null,
            ...(supportsShippingSnapshotCols
              ? {
                  pickupPincode: serviceability.pickupPincode || null,
                  actualWeightKg: wd?.actualWeightKg ?? null,
                  volumetricWeightKg: wd?.volumetricWeightKg ?? null,
                  chargeableWeightKg: wd?.chargeableWeightKg ?? null,
                  packageDimensions: wd?.dimensions ?? null,
                  baseShippingCharge: cb?.baseFreight ?? null,
                  codCharge: cb?.codCharge ?? 0,
                  shippingGst: cb?.gstAmount ?? null,
                  otherShippingCharges: cb?.otherCharges ?? 0,
                  estimatedShippingCharge: cb?.totalEstimatedCharge ?? null,
                  selectedShippingService: serviceability.courierPartner || null,
                  rateCalculatedAt: serviceability.rateCalculatedAt || new Date(),
                  shippingRateSnapshot: snapshotPayload,
                }
              : {}),
            internalNotes: internalNote,
            items: {
              create: orderItemsData,
            },
            statusHistory: {
              create: [
                {
                  status,
                  notes: historyNote,
                },
              ],
            },
          },
          include: {
            items: true,
          },
        });

        if (!supportsShippingSnapshotCols) {
          await tx.$executeRaw`
            UPDATE \`Order\`
            SET pickup_pincode = ${serviceability.pickupPincode || null},
                actual_weight_kg = ${wd?.actualWeightKg ?? null},
                volumetric_weight_kg = ${wd?.volumetricWeightKg ?? null},
                chargeable_weight_kg = ${wd?.chargeableWeightKg ?? null},
                package_dimensions = ${JSON.stringify(wd?.dimensions || null)},
                base_shipping_charge = ${cb?.baseFreight ?? null},
                cod_charge = ${cb?.codCharge ?? 0},
                shipping_gst = ${cb?.gstAmount ?? null},
                other_shipping_charges = ${cb?.otherCharges ?? 0},
                estimated_shipping_charge = ${cb?.totalEstimatedCharge ?? deliveryCharge},
                selected_shipping_service = ${serviceability.courierPartner || null},
                rate_calculated_at = ${serviceability.rateCalculatedAt || new Date()},
                shipping_rate_snapshot = ${JSON.stringify(snapshotPayload)}
            WHERE id = ${order.id}
          `;
        }

        if (couponRecord) {
          await tx.couponUsage.create({
            data: {
              couponId: couponRecord.id,
              customerId: customer.id,
              customerPhone: cleanPhone,
              orderId: order.id,
              orderNumber: order.orderNumber,
              discountApplied: discountAmount,
            },
          });

          await tx.coupon.update({
            where: { id: couponRecord.id },
            data: { usedCount: { increment: 1 } },
          });
        }

        await Promise.all([...stockUpdates, ...soldUpdates]);

        return { order, items: orderItemsData };
      });
      break;
    } catch (txErr) {
      const isOrderNumCollision =
        txErr instanceof Prisma.PrismaClientKnownRequestError &&
        txErr.code === 'P2002' &&
        String(txErr.meta?.target || '').includes('orderNumber');
      if (isOrderNumCollision && attempt < maxOrderRetries - 1) {
        continue;
      }
      throw txErr;
    }
  }

  const orderedVariantIds = (transactionResult?.items || [])
    .map((item) => item.variantId)
    .filter(Boolean);
  if (orderedVariantIds.length > 0) {
    import('../services/lowStockAlert.service.js')
      .then(({ evaluateLowStockForVariants }) => evaluateLowStockForVariants(orderedVariantIds))
      .catch((err) => console.warn('[LowStockAlert] Order create hook error:', err?.message));
  }

  return {
    ...transactionResult,
    serviceability,
    whatsappBoutiqueNumber,
  };
}

/**
 * POST /api/orders
 * Atomic Prisma Order Creation (Online Razorpay payments only; COD rejected)
 */
export const createOrder = async (req, res, next) => {
  try {
    const {
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      city,
      state,
      pincode,
      notes,
      couponCode,
      paymentMethod: rawPaymentMethod = 'ONLINE',
      paymentOption: rawPaymentOption = null,
      items,
    } = req.body;

    if (!isAllowedOnlinePaymentMethod(rawPaymentMethod, rawPaymentOption)) {
      return sendError(res, {
        message:
          'Cash on Delivery (COD) is not available. Only online payments via Razorpay (UPI, Cards, Netbanking, Wallets, EMI, Pay Later) are accepted.',
        statusCode: 400,
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return sendError(res, {
        message: 'Your order must contain at least one item.',
        statusCode: 400,
      });
    }

    const { order: initialOrder, items: savedItems, serviceability, whatsappBoutiqueNumber } =
      await persistOrderTransaction({
        customerName,
        customerPhone,
        customerEmail,
        shippingAddress,
        city,
        state,
        pincode,
        notes,
        couponCode,
        items,
        authenticatedCustomerId: req.customer?.id || null,
        status: 'NEW',
        paymentStatus: 'PENDING',
        internalNote: 'Online checkout order via Razorpay.',
        historyNote: 'Order created awaiting Razorpay online payment verification.',
      });

    const order = initialOrder;

    // Generate Razorpay Order Session
    let razorpayData = null;
    if (Number(order.total) > 0) {
      try {
        const rzpOrder = await createRazorpayOrder({
          amount: Number(order.total),
          receipt: order.orderNumber,
          notes: {
            orderNumber: order.orderNumber,
            customerPhone: order.customerPhone,
            customerName: order.customerName,
          },
        });

        await prisma.order.update({
          where: { id: order.id },
          data: {
            razorpayOrderId: rzpOrder.id,
          },
        });

        razorpayData = {
          orderId: rzpOrder.id,
          amount: rzpOrder.amount,
          currency: rzpOrder.currency,
          keyId: (process.env.RAZORPAY_KEY_ID || '').trim() || undefined,
        };
      } catch (rzpErr) {
        console.warn('[Razorpay Order Note]: Could not create Razorpay order session:', rzpErr.message);
      }
    }

    const cleanBoutiquePhone = whatsappBoutiqueNumber.replace(/[^0-9]/g, '');
    const waText = `Hello Muskan Collection! I have placed order *#${order.orderNumber}* for *₹${Number(order.total).toLocaleString('en-IN')}*. Please confirm my order.\nName: ${order.customerName}\nPhone: ${order.customerPhone}`;
    const whatsappConfirmationUrl = `https://wa.me/${cleanBoutiquePhone}?text=${encodeURIComponent(waText)}`;

    sendOrderEmails({ order, items: savedItems }).catch(() => { });

    return sendSuccess(res, {
      message: 'Order initialized for Razorpay online payment.',
      statusCode: 201,
      data: {
        orderId: order.id,
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        total: Number(order.total),
        subtotal: Number(order.subtotal),
        discountAmount: Number(order.discountAmount),
        deliveryCharge: Number(order.deliveryCharge),
        isFreeShipping: Number(order.deliveryCharge) === 0,
        shippingSettingsSnapshot: order.shippingSettingsSnapshot || null,
        status: order.status,
        paymentMethod: 'ONLINE',
        paymentOption: rawPaymentOption || 'razorpay',
        paymentStatus: order.paymentStatus,
        trackingNumber: order.trackingNumber || null,
        awbCode: order.awbCode || null,
        trackingUrl: order.trackingUrl || null,
        shipmentStatus: order.shipmentStatus || null,
        estimatedDelivery: order.estimatedDelivery || serviceability.estimatedDelivery,
        estimatedDays: serviceability.estimatedDays,
        razorpay: razorpayData,
        whatsappConfirmationUrl,
        itemsCount: savedItems.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

const USER_PANEL_TRACKING_STEPS = [
  { key: 'CONFIRMED', label: 'Order Confirmed', desc: 'Verified by boutique' },
  { key: 'PICKED_UP', label: 'Picked Up', desc: 'Collected by courier' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', desc: 'Arriving today' },
  { key: 'DELIVERED', label: 'Delivered', desc: 'Received by customer' },
];

const buildPublicTrackingSummary = (order) => {
  const st = String(order?.status || '').toUpperCase();
  const ship = String(order?.shipmentStatus || '').toUpperCase();

  let currentStageIndex = 0;
  if (st === 'DELIVERED' || ship === 'DELIVERED') {
    currentStageIndex = 3;
  } else if (ship.includes('OUT_FOR_DELIVERY') || ship.includes('OUT FOR DELIVERY') || ship === 'OFD') {
    currentStageIndex = 2;
  } else if (
    ship.includes('PICKED_UP') ||
    ship.includes('PICKED UP') ||
    ship.includes('IN_TRANSIT') ||
    ship === 'TRANSIT' ||
    ship.includes('SHIPPED') ||
    Boolean(order?.pickedUpAt) ||
    st === 'DISPATCHED'
  ) {
    currentStageIndex = 1;
  }

  return {
    currentStageIndex,
    trackingSteps: USER_PANEL_TRACKING_STEPS.map((step, idx) => ({
      ...step,
      completed: currentStageIndex >= idx,
      current: currentStageIndex === idx && st !== 'DELIVERED',
      upcoming: idx > currentStageIndex,
    })),
  };
};

/**
 * GET /api/orders/track?orderNumber=&phone=
 * Public: Secure Order Tracking (Returns only when BOTH match)
 */
export const trackOrder = async (req, res, next) => {
  try {
    const { orderNumber, phone } = req.query;

    if (!orderNumber || !phone) {
      return sendError(res, {
        message: 'Order not found. Please provide both Order Number and Mobile Number.',
        statusCode: 404,
      });
    }

    const cleanOrderNumber = orderNumber.trim();
    const cleanPhone = phone.trim();

    const order = await prisma.order.findFirst({
      where: {
        customerPhone: cleanPhone,
        OR: [
          { orderNumber: cleanOrderNumber },
          { trackingNumber: cleanOrderNumber },
          { awbCode: cleanOrderNumber },
        ],
      },
      include: {
        items: true,
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            status: true,
            location: true,
            eventCode: true,
            notes: true,
            createdAt: true,
          },
        },
      },
    });

    if (!order) {
      return sendError(res, {
        message: 'Order not found. Please verify your order number and mobile number.',
        statusCode: 404,
      });
    }

    const { currentStageIndex, trackingSteps } = buildPublicTrackingSummary(order);

    // Return safe customer fields (omit internalNotes)
    return sendSuccess(res, {
      message: 'Order tracking details retrieved.',
      data: {
        orderNumber: order.orderNumber,
        createdAt: order.createdAt,
        status: order.status,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress,
        city: order.city,
        state: order.state,
        pincode: order.pincode,
        subtotal: Number(order.subtotal),
        discount: Number(order.discountAmount),
        discountAmount: Number(order.discountAmount),
        deliveryCharge: Number(order.deliveryCharge),
        total: Number(order.total),
        totalAmount: Number(order.total),
        shippingSettingsSnapshot: order.shippingSettingsSnapshot || null,
        courier: order.courier,
        courierName: order.courier,
        trackingNumber: order.trackingNumber,
        awbCode: order.awbCode,
        shipmentId: order.shipmentId,
        shipmentStatus: order.shipmentStatus,
        trackingUrl: order.trackingUrl,
        estimatedDelivery: order.estimatedDelivery,
        pickedUpAt: order.pickedUpAt,
        deliveredAt: order.deliveredAt,
        currentStageIndex,
        trackingSteps,
        items: order.items.map((i) => ({
          id: i.id,
          productName: i.productName,
          productTitle: i.productName,
          productSku: i.productSku,
          colorName: i.colorName,
          sizeName: i.sizeName,
          productImage: i.productImage,
          unitPrice: Number(i.unitPrice),
          quantity: i.quantity,
          subtotal: Number(i.subtotal),
          totalPrice: Number(i.subtotal),
        })),
        statusHistory: order.statusHistory,
      },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN CONTROLLERS: ORDER MANAGEMENT & STATUS TRANSITIONS
// =========================================================================

/**
 * GET /api/admin/orders
 * Admin: Paginated and filterable list of all boutique orders
 */
export const getAdminOrders = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, status, search, sort = 'newest' } = req.query;

    const take = Math.min(parseInt(limit, 10) || 10, 50);
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const skip = (currentPage - 1) * take;

    const where = {};

    if (status) {
      where.status = status;
    }

    if (search) {
      const q = search.trim();
      where.OR = [
        { orderNumber: { contains: q } },
        { customerName: { contains: q } },
        { customerPhone: { contains: q } },
      ];
    }

    let orderBy = { createdAt: 'desc' };
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };
    if (sort === 'total_desc') orderBy = { total: 'desc' };
    if (sort === 'total_asc') orderBy = { total: 'asc' };

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        take,
        skip,
        orderBy,
        include: {
          items: {
            select: {
              id: true,
              productName: true,
              productSku: true,
              sizeName: true,
              colorName: true,
              productImage: true,
              quantity: true,
              unitPrice: true,
              subtotal: true,
            },
          },
          statusHistory: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { status: true, notes: true, createdAt: true },
          },
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              invoiceDate: true,
              emailStatus: true,
              emailSentAt: true,
              netAmountPaise: true,
            },
          },
          creditNotes: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, creditNoteNumber: true, issuedAt: true },
          },
        },
      }),
    ]);

    const formattedOrders = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      customerEmail: o.customerEmail,
      city: o.city,
      state: o.state,
      pincode: o.pincode,
      status: o.status,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      total: Number(o.total),
      subtotal: Number(o.subtotal),
      discountAmount: Number(o.discountAmount),
      deliveryCharge: Number(o.deliveryCharge),
      shippingSettingsSnapshot: o.shippingSettingsSnapshot || null,
      itemsCount: o.items.length,
      items: o.items.map((i) => ({
        ...i,
        unitPrice: Number(i.unitPrice),
        subtotal: Number(i.subtotal),
      })),
      latestStatusNote: o.statusHistory?.[0]?.notes || null,
      courier: o.courier,
      trackingNumber: o.trackingNumber,
      invoice: o.invoice
        ? {
          ...o.invoice,
          netAmountPaise: Number(o.invoice.netAmountPaise),
        }
        : null,
      creditNote: o.creditNotes?.[0] || null,
      createdAt: o.createdAt,
    }));

    return sendSuccess(res, {
      message: 'Admin orders retrieved successfully.',
      data: formattedOrders,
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
 * GET /api/admin/orders/:id
 * Admin: Get complete order details with history, items, and internal notes
 */
export const getAdminOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        customer: true,
        coupon: true,
        invoice: {
          select: {
            id: true,
            invoiceNumber: true,
            invoiceDate: true,
            emailStatus: true,
            emailSentAt: true,
            netAmountPaise: true,
            gstTotalPaise: true,
          },
        },
        creditNotes: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        shipment: true,
        shipmentTrackingEvents: {
          orderBy: { eventDate: 'desc' },
          take: 25,
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          include: {
            admin: {
              select: { id: true, name: true, email: true },
            },
          },
        },
      },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    return sendSuccess(res, {
      message: 'Order retrieved successfully.',
      data: {
        ...order,
        total: Number(order.total),
        subtotal: Number(order.subtotal),
        discountAmount: Number(order.discountAmount),
        deliveryCharge: Number(order.deliveryCharge),
        shippingSettingsSnapshot: order.shippingSettingsSnapshot || null,
        invoice: order.invoice
          ? {
              ...order.invoice,
              netAmountPaise: Number(order.invoice.netAmountPaise),
              gstTotalPaise: Number(order.invoice.gstTotalPaise),
            }
          : null,
        creditNotes: Array.isArray(order.creditNotes)
          ? order.creditNotes.map((cn) => ({
              ...cn,
              amountPaise: Number(cn.amountPaise),
            }))
          : [],
        items: order.items.map((i) => ({
          ...i,
          unitPrice: Number(i.unitPrice),
          subtotal: Number(i.subtotal),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/orders/:id/status
 * Admin: Update order status, log history, and restore stock on CANCELLED
 */
export const updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    const validStatuses = ['NEW', 'CONFIRMED', 'PROCESSING', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];
    if (!validStatuses.includes(status)) {
      return sendError(res, {
        message: `Invalid status: ${status}. Must be one of: ${validStatuses.join(', ')}`,
        statusCode: 400,
      });
    }

    const order = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const previousStatus = order.status;

    const updatedOrder = await prisma.$transaction(async (tx) => {
      // 1. If transitioning to CANCELLED and was not already cancelled, restore inventory
      if (status === 'CANCELLED' && previousStatus !== 'CANCELLED') {
        for (const item of order.items) {
          if (item.variantId) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            });
          }
          if (item.productId) {
            await tx.product.update({
              where: { id: item.productId },
              data: { soldCount: { decrement: item.quantity } },
            });
          }
        }
      }

      // 2. If transitioning FROM CANCELLED back to active, decrement inventory again
      if (previousStatus === 'CANCELLED' && status !== 'CANCELLED') {
        for (const item of order.items) {
          if (item.variantId) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { decrement: item.quantity } },
            });
          }
          if (item.productId) {
            await tx.product.update({
              where: { id: item.productId },
              data: { soldCount: { increment: item.quantity } },
            });
          }
        }
      }

      // 3. Update Order status
      const updated = await tx.order.update({
        where: { id },
        data: { status },
      });

      // 4. Log in OrderStatusHistory
      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          status,
          notes: notes?.trim() || `Status updated from ${previousStatus} to ${status} by admin.`,
          adminId: req.admin?.id || null,
        },
      });

      return updated;
    });

    if (
      (status === 'CANCELLED' && previousStatus !== 'CANCELLED') ||
      (previousStatus === 'CANCELLED' && status !== 'CANCELLED')
    ) {
      const affectedVariantIds = (order.items || []).map((i) => i.variantId).filter(Boolean);
      if (affectedVariantIds.length > 0) {
        import('../services/lowStockAlert.service.js')
          .then(({ evaluateLowStockForVariants }) => evaluateLowStockForVariants(affectedVariantIds))
          .catch((err) => console.warn('[LowStockAlert] Order status hook error:', err?.message));
      }
    }

    if (status === 'CONFIRMED' || status === 'DELIVERED') {
      triggerAsyncInvoicePipeline(id);
    } else if (status === 'CANCELLED') {
      setImmediate(() => {
        generateCreditNoteForOrder(id, notes?.trim() || 'Order cancelled by admin').catch(
          (err) => console.warn('[CreditNote] Admin cancel note error:', err.message)
        );
      });
    }

    return sendSuccess(res, {
      message: `Order status updated to ${status}.`,
      data: updatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/orders/:id/tracking
 * Admin: Update courier partner, tracking number, and tracking portal URL
 */
export const updateOrderTracking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { courier, trackingNumber, trackingUrl } = req.body;

    const order = await prisma.order.findUnique({
      where: { id },
    });

    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const resOrder = await tx.order.update({
        where: { id },
        data: {
          courier: courier?.trim() || null,
          trackingNumber: trackingNumber?.trim() || null,
          awbCode: trackingNumber?.trim() || order.awbCode,
          trackingUrl: trackingUrl?.trim() || order.trackingUrl,
          shipmentStatus:
            order.status === 'NEW' || order.status === 'CONFIRMED' || order.status === 'PROCESSING'
              ? 'PICKUP_SCHEDULED'
              : order.shipmentStatus,
          status:
            order.status === 'NEW' || order.status === 'CONFIRMED' || order.status === 'PROCESSING'
              ? 'DISPATCHED'
              : order.status,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: id,
          status: resOrder.status,
          location: 'Mumbai Flagship Atelier',
          eventCode: 'TRACKING_UPDATED',
          notes: `Tracking details updated: ${courier || 'Express Courier'} (${trackingNumber || 'No AWB'})${trackingUrl ? ` · Portal: ${trackingUrl}` : ''
            }.`,
          adminId: req.admin?.id || null,
        },
      });

      return resOrder;
    });

    return sendSuccess(res, {
      message: 'Tracking details updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/orders/:id/shipment
 * Admin: Manually trigger or re-book automated courier shipment
 */
export const createAdminOrderShipment = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { force = false } = req.body || {};

    const updatedOrder = await createShipmentForOrder(id, { force: Boolean(force) });

    return sendSuccess(res, {
      message: `Shipment booked via ${updatedOrder.courier} (AWB: ${updatedOrder.awbCode}).`,
      data: updatedOrder,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/admin/orders/:id/simulate-webhook
 * Admin: Dispatch a courier status scan event via the webhook processor
 */
export const simulateAdminCourierWebhook = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, location, notes } = req.body;

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) {
      return sendError(res, { message: 'Order not found.', statusCode: 404 });
    }

    const result = await processCourierWebhook({
      orderNumber: order.orderNumber,
      awb: order.awbCode || order.trackingNumber,
      current_status: status || 'IN_TRANSIT',
      location: location || `${order.city} Hub`,
      notes,
      courier_name: order.courier,
    });

    return sendSuccess(res, {
      message: `Courier status updated to ${result.shipmentStatus}.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/admin/orders/:id/notes
 * Admin: Update internal boutique notes
 */
export const updateOrderNotes = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { internalNotes } = req.body;

    const updated = await prisma.order.update({
      where: { id },
      data: { internalNotes: internalNotes || null },
    });

    return sendSuccess(res, {
      message: 'Internal notes saved successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};
