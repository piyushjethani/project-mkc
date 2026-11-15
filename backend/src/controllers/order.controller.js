import prisma from '../config/prisma.js';
import { calculateCouponDiscount } from '../services/coupon.service.js';
import { sendOrderEmails } from '../services/email.service.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { AppError } from '../middleware/errorHandler.js';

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
      items,
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return sendError(res, {
        message: 'Your order must contain at least one item.',
        statusCode: 400,
      });
    }

    // Load store delivery settings
    const settings = await prisma.shopSettings.findUnique({
      where: { id: 'default' },
    });

    const standardCharge = Number(settings?.standardShippingCharge) || 250;
    const freeThreshold = Number(settings?.freeShippingThreshold) || 25000;
    const whatsappBoutiqueNumber = settings?.whatsappNumber || '+91 98200 12345';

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

      // 4. Upsert Customer by Phone
      const cleanPhone = customerPhone.trim();
      const customer = await tx.customer.upsert({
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

    const { order, items: savedItems } = transactionResult;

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
        orderNumber: cleanOrderNumber,
        customerPhone: cleanPhone,
      },
      include: {
        items: true,
        statusHistory: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            status: true,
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
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress,
        city: order.city,
        state: order.state,
        pincode: order.pincode,
        subtotal: Number(order.subtotal),
        discountAmount: Number(order.discountAmount),
        deliveryCharge: Number(order.deliveryCharge),
        total: Number(order.total),
        totalAmount: Number(order.total),
        courier: order.courier,
        trackingNumber: order.trackingNumber,
        trackingUrl: order.trackingUrl,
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
