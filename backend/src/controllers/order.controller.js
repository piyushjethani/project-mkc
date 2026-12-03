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

/**
 * Generate human-friendly order number e.g. MC-2026-000105
 */
async function generateOrderNumber() {
  const currentYear = new Date().getFullYear();
  const count = await prisma.order.count();
  const nextSeq = (count + 1).toString().padStart(6, '0');
  return `MC-${currentYear}-${nextSeq}`;
}

/**
 * POST /api/orders
 * Public Guest Checkout - Atomic Prisma Transaction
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
      paymentMethod = 'ONLINE',
      items,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return sendError(res, {
        message: 'Your order must contain at least one item.',
        statusCode: 400,
      });
    }

    // Load store delivery settings & verify PIN serviceability
    const settings = await prisma.shopSettings.findUnique({
      where: { id: 'default' },
    });

    const serviceability = await checkPincodeServiceability({
      pincode,
      subtotal: 0,
      paymentMethod,
    });

    if (!serviceability.serviceable) {
      return sendError(res, {
        message: serviceability.message || `Delivery is not currently available for PIN code ${pincode}.`,
        statusCode: 400,
      });
    }

    if (paymentMethod === 'COD' && !serviceability.codAvailable) {
      return sendError(res, {
        message: `Cash on Delivery (COD) is not available for PIN code ${pincode}. Please select Online Payment.`,
        statusCode: 400,
      });
    }

    const standardCharge = serviceability.standardShippingCharge || Number(settings?.standardShippingCharge) || 250;
    const freeThreshold = serviceability.freeShippingThreshold || Number(settings?.freeShippingThreshold) || 25000;
    const whatsappBoutiqueNumber = settings?.whatsappNumber || '+91 98293 56967';

    // Execute atomic transaction
    const transactionResult = await prisma.$transaction(async (tx) => {
      let computedSubtotal = 0;
      const orderItemsData = [];
      const stockUpdates = [];
      const soldUpdates = [];

      // 1. Fetch, validate stock, and calculate prices strictly from DB
      for (const item of items) {
        const variant = await tx.productVariant.findUnique({
          where: { id: item.variantId },
          include: {
            product: {
              include: {
                images: { where: { isPrimary: true }, take: 1 },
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

        const unitPrice = variant.priceOverride
          ? Number(variant.priceOverride)
          : Number(variant.product.basePrice);

        const lineSubtotal = unitPrice * requestedQty;
        computedSubtotal += lineSubtotal;

        orderItemsData.push({
          productId: variant.productId,
          variantId: variant.id,
          productName: variant.product.name,
          productSku: variant.sku,
          colorName: variant.color.name,
          sizeName: variant.size.name,
          productImage: variant.product.images?.[0]?.url || null,
          hsnCode: variant.product.hsnCode || variant.product.category?.hsnCode || '6204',
          gstRate: Number(variant.product.gstRate ?? variant.product.category?.gstRate ?? 5),
          unitPrice,
          quantity: requestedQty,
          subtotal: lineSubtotal,
        });

        // Queue stock decrement
        stockUpdates.push(
          tx.productVariant.update({
            where: { id: variant.id },
            data: { stock: { decrement: requestedQty } },
          })
        );

        // Queue soldCount increment
        soldUpdates.push(
          tx.product.update({
            where: { id: variant.productId },
            data: { soldCount: { increment: requestedQty } },
          })
        );
      }

      // 2. Validate Coupon Server-Side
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

      // 3. Compute Delivery Charge Server-Side
      const deliveryCharge = computedSubtotal >= freeThreshold ? 0 : standardCharge;
      const computedTotal = Math.max(0, computedSubtotal - discountAmount + deliveryCharge);

      // 4. Link authenticated customer or upsert Customer by Phone
      const cleanPhone = customerPhone.trim();
      let customer;
      if (req.customer?.id) {
        customer = await tx.customer.update({
          where: { id: req.customer.id },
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
            name: customerName,
            email: customerEmail || undefined,
            address: shippingAddress,
            city,
            state,
            pincode,
          },
          create: {
            name: customerName,
            phone: cleanPhone,
            email: customerEmail || null,
            address: shippingAddress,
            city,
            state,
            pincode,
          },
        });
      }

      // 5. Generate unique human-readable order number
      const orderNumber = await generateOrderNumber();

      // 6. Create Order with snapshots and status history
      const order = await tx.order.create({
        data: {
          orderNumber,
          customerId: customer.id,
          customerName: customerName.trim(),
          customerPhone: cleanPhone,
          customerEmail: customerEmail?.trim() || null,
          shippingAddress: shippingAddress.trim(),
          city: city.trim(),
          state: state.trim(),
          pincode: pincode.trim(),
          notes: notes?.trim() || null,
          subtotal: computedSubtotal,
          discountAmount,
          deliveryCharge,
          total: computedTotal,
          couponCode: couponRecord ? couponRecord.code : null,
          couponId: couponRecord ? couponRecord.id : null,
          status: 'NEW',
          paymentMethod: paymentMethod === 'COD' ? 'COD' : 'ONLINE',
          paymentStatus: paymentMethod === 'COD' ? 'COD_PENDING' : 'PENDING',
          internalNotes: 'Guest checkout order. Verification call/WhatsApp required.',
          items: {
            create: orderItemsData,
          },
          statusHistory: {
            create: [
              {
                status: 'NEW',
                notes: 'Order placed by customer via online guest checkout.',
              },
            ],
          },
        },
        include: {
          items: true,
        },
      });

      // 7. Record CouponUsage if coupon was used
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

      // 8. Execute all variant stock decrements and product soldCount increments
      await Promise.all([...stockUpdates, ...soldUpdates]);

      return { order, items: orderItemsData };
    });

    const { order: initialOrder, items: savedItems } = transactionResult;
    let order = initialOrder;

    // Auto-create shipment for Cash on Delivery (COD) orders immediately after confirmation
    if (paymentMethod === 'COD') {
      try {
        order = await createShipmentForOrder(order.id);
      } catch (shipErr) {
        console.warn('[COD Shipment Note]: Could not auto-book shipment:', shipErr.message);
      }
    }

    // If Online Payment, generate Razorpay Order Session
    let razorpayData = null;
    if (paymentMethod === 'ONLINE' && Number(order.total) > 0) {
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
          keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_SdJwqPowTwbC86',
        };
      } catch (rzpErr) {
        console.warn('[Razorpay Order Note]: Could not create Razorpay order session:', rzpErr.message);
      }
    }

    // Prefill WhatsApp confirmation link for customer
    const cleanBoutiquePhone = whatsappBoutiqueNumber.replace(/[^0-9]/g, '');
    const waText = `Hello Muskan Collection! I have just placed order *#${order.orderNumber}* for *₹${Number(order.total).toLocaleString('en-IN')}*. Please confirm my order.\nName: ${order.customerName}\nPhone: ${order.customerPhone}`;
    const whatsappConfirmationUrl = `https://wa.me/${cleanBoutiquePhone}?text=${encodeURIComponent(waText)}`;

    // Dispatch emails in background (never blocks response)
    sendOrderEmails({ order, items: savedItems }).catch(() => {});

    return sendSuccess(res, {
      message: 'Order placed successfully! Our team will verify and confirm via call/WhatsApp.',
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
        status: order.status,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        courier: order.courier || serviceability.courierPartner,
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
          notes: `Tracking details updated: ${courier || 'Express Courier'} (${trackingNumber || 'No AWB'})${
            trackingUrl ? ` · Portal: ${trackingUrl}` : ''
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
