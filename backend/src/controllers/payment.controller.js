import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  getRazorpayKeyId,
} from '../services/razorpay.service.js';
import { createShipmentForOrder } from '../services/courier.service.js';
import { triggerAsyncInvoicePipeline } from '../services/invoiceWorker.js';
import { sendOrderEmails } from '../services/email.service.js';
import {
  isAllowedOnlinePaymentMethod,
  persistOrderTransaction,
  validateCheckoutDraft,
} from './order.controller.js';

const getCheckoutTokenSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (secret && String(secret).trim().length >= 32) return String(secret).trim();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be configured with a strong value (32+ chars) in production.');
  }
  return 'dev_only_muskan_jwt_secret_change_me_2026_32chars';
};

/**
 * GET /api/payment/config
 * Public: Exposes client-safe Razorpay Key ID
 */
export const getRazorpayConfig = async (req, res, next) => {
  try {
    const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    if (!keyId) {
      if (process.env.NODE_ENV === 'production') {
        return sendError(res, { message: 'Payment gateway is not configured.', statusCode: 503 });
      }
      return sendSuccess(res, {
        message: 'Razorpay configuration retrieved',
        data: {
          keyId: getRazorpayKeyId(),
          currency: 'INR',
          name: 'MUSKAN COLLECTION',
          description: "Luxury Indian Women's Ethnic & Bridal Wear",
        },
      });
    }
    return sendSuccess(res, {
      message: 'Razorpay configuration retrieved',
      data: {
        keyId,
        currency: 'INR',
        name: 'MUSKAN COLLECTION',
        description: "Luxury Indian Women's Ethnic & Bridal Wear",
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payment/initiate
 * Validates checkout payload & stock server-side and creates a Razorpay Order WITHOUT placing a DB order yet.
 * Orders are persisted only after Razorpay payment succeeds & signature is verified in /api/payment/verify.
 */
export const initiateCheckoutPayment = async (req, res, next) => {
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
      selectedCourierId = null,
      paymentMethod: rawPaymentMethod = 'ONLINE',
      paymentOption: rawPaymentOption = null,
      items,
    } = req.body;

    if (!isAllowedOnlinePaymentMethod(rawPaymentMethod, rawPaymentOption)) {
      return sendError(res, {
        message:
          'Cash on Delivery (COD) is not available. Only online payments via Razorpay are accepted.',
        statusCode: 400,
      });
    }

    const draft = await validateCheckoutDraft({
      customerName,
      customerPhone,
      customerEmail,
      shippingAddress,
      city,
      state,
      pincode,
      notes,
      couponCode,
      selectedCourierId,
      items,
    });

    const receiptRef = `chk_${Date.now()}_${String(draft.customerPhone).slice(-4)}`;
    const rzpOrder = await createRazorpayOrder({
      amount: Number(draft.total),
      receipt: receiptRef,
      notes: {
        customerPhone: draft.customerPhone,
        customerName: draft.customerName,
      },
    });

    const checkoutToken = jwt.sign(
      {
        kind: 'CHECKOUT_SESSION',
        razorpayOrderId: rzpOrder.id,
        authenticatedCustomerId: req.customer?.id || null,
        draft: {
          customerName: draft.customerName,
          customerPhone: draft.customerPhone,
          customerEmail: draft.customerEmail,
          shippingAddress: draft.shippingAddress,
          city: draft.city,
          state: draft.state,
          pincode: draft.pincode,
          notes: draft.notes,
          couponCode: draft.couponCode,
          selectedCourierId: draft.selectedCourierId || null,
          items: draft.items,
          subtotal: draft.subtotal,
          discountAmount: draft.discountAmount,
          deliveryCharge: draft.deliveryCharge,
          total: draft.total,
          shippingSettingsSnapshot: draft.shippingSettingsSnapshot || null,
        },
      },
      getCheckoutTokenSecret(),
      { expiresIn: '45m' }
    );

    return sendSuccess(res, {
      message: 'Razorpay checkout session initiated.',
      data: {
        keyId: getRazorpayKeyId(),
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        checkoutToken,
        subtotal: draft.subtotal,
        discountAmount: draft.discountAmount,
        deliveryCharge: draft.deliveryCharge,
        isFreeShipping: Boolean(draft.isFreeShipping),
        deliveryBreakdown: draft.deliveryBreakdown || null,
        total: draft.total,
        estimatedDelivery: draft.serviceability.estimatedDelivery,
        estimatedDays: draft.serviceability.estimatedDays,
        courierPartner: draft.serviceability.courierPartner || null,
        selectedCourierId: draft.selectedCourierId || null,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payment/create-order
 * Initiates Razorpay Order for an existing pending online order
 */
export const createPaymentOrder = async (req, res, next) => {
  try {
    const { orderNumber, paymentMethod, paymentOption, customerPhone } = req.body;

    if (!isAllowedOnlinePaymentMethod(paymentMethod, paymentOption)) {
      return sendError(res, {
        message: 'Cash on Delivery (COD) is disabled. Only online payments via Razorpay are supported.',
        statusCode: 400,
      });
    }

    if (!orderNumber) {
      return sendError(res, {
        message: 'Order number is required to initiate Razorpay checkout.',
        statusCode: 400,
      });
    }

    const order = await prisma.order.findUnique({
      where: { orderNumber },
    });

    if (!order) {
      return sendError(res, {
        message: `Order #${orderNumber} not found.`,
        statusCode: 404,
      });
    }

    // Ownership/binding check to prevent creating payment sessions for arbitrary orders.
    if (order.customerId) {
      if (!req.customer?.id || req.customer.id !== order.customerId) {
        return sendError(res, { message: 'Order not found.', statusCode: 404 });
      }
    } else {
      const reqPhone = String(customerPhone || '').replace(/\D/g, '').slice(-10);
      const orderPhone = String(order.customerPhone || '').replace(/\D/g, '').slice(-10);
      if (!reqPhone || !orderPhone || reqPhone !== orderPhone) {
        return sendError(res, { message: 'Order not found.', statusCode: 404 });
      }
    }

    if (order.paymentStatus === 'PAID') {
      return sendError(res, { message: 'This order is already paid.', statusCode: 400 });
    }

    const rzpOrder = await createRazorpayOrder({
      amount: Number(order.total),
      receipt: order.orderNumber,
      notes: {
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
      },
    });

    await prisma.order.update({
      where: { id: order.id },
      data: {
        razorpayOrderId: rzpOrder.id,
        paymentMethod: 'ONLINE',
        paymentStatus: 'PENDING',
      },
    });

    return sendSuccess(res, {
      message: 'Razorpay payment order created successfully.',
      data: {
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        keyId: getRazorpayKeyId(),
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        customerEmail: order.customerEmail,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/payment/verify
 * Cryptographically verifies Razorpay payment signature & creates/confirms paid order atomically
 */
export const verifyPayment = async (req, res, next) => {
  try {
    const {
      orderNumber,
      checkoutToken,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      paymentMethod,
      paymentOption,
    } = req.body;

    if (!isAllowedOnlinePaymentMethod(paymentMethod, paymentOption)) {
      return sendError(res, {
        message: 'Cash on Delivery (COD) is disabled. Only online payments via Razorpay are supported.',
        statusCode: 400,
      });
    }

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return sendError(res, {
        message: 'Missing Razorpay verification parameters.',
        statusCode: 400,
      });
    }

    const isValid = verifyRazorpaySignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!isValid) {
      if (orderNumber) {
        await prisma.order.updateMany({
          where: { orderNumber },
          data: { paymentStatus: 'FAILED' },
        });
      }

      return sendError(res, {
        message: 'Invalid Razorpay payment signature. Payment verification failed.',
        statusCode: 400,
      });
    }

    let finalOrder = null;

    if (checkoutToken) {
      let decoded;
      try {
        decoded = jwt.verify(checkoutToken, getCheckoutTokenSecret());
      } catch {
        return sendError(res, {
          message: 'Checkout session expired or invalid. Please verify your payment status with support.',
          statusCode: 400,
        });
      }

      if (decoded?.kind !== 'CHECKOUT_SESSION' || decoded?.razorpayOrderId !== razorpayOrderId) {
        return sendError(res, {
          message: 'Checkout session does not match this Razorpay payment order.',
          statusCode: 400,
        });
      }

      // Idempotency guard against duplicate verify calls or webhook racing
      const existingOrder = await prisma.order.findFirst({
        where: {
          OR: [{ razorpayOrderId }, { razorpayPaymentId }],
        },
        include: { items: true },
      });

      if (existingOrder) {
        finalOrder = existingOrder;
      } else {
        try {
          const created = await persistOrderTransaction({
            ...decoded.draft,
            authenticatedCustomerId: decoded.authenticatedCustomerId || req.customer?.id || null,
            frozenDeliveryCharge: decoded.draft.deliveryCharge,
            frozenDeliverySnapshot: decoded.draft.shippingSettingsSnapshot || null,
            status: 'CONFIRMED',
            paymentStatus: 'PAID',
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            internalNote: `Online payment verified via Razorpay (Payment ID: ${razorpayPaymentId}).`,
            historyNote: `Payment of ₹${Number(decoded.draft.total).toLocaleString(
              'en-IN'
            )} verified successfully via Razorpay (Payment ID: ${razorpayPaymentId}).`,
          });

          finalOrder = created.order;
          sendOrderEmails({ order: finalOrder, items: created.items }).catch(() => {});
        } catch (txErr) {
          if (txErr?.code === 'P2002') {
            const racedOrder = await prisma.order.findFirst({
              where: {
                OR: [{ razorpayOrderId }, { razorpayPaymentId }],
              },
              include: { items: true },
            });
            if (racedOrder) {
              finalOrder = racedOrder;
            } else {
              throw txErr;
            }
          } else {
            throw txErr;
          }
        }
      }
    } else {
      const order = orderNumber
        ? await prisma.order.findUnique({ where: { orderNumber } })
        : await prisma.order.findFirst({ where: { razorpayOrderId } });

      if (!order || order.razorpayOrderId !== razorpayOrderId) {
        return sendError(res, {
          message: 'Associated order could not be located for payment confirmation.',
          statusCode: 404,
        });
      }

      if (order.paymentStatus === 'PAID' && order.razorpayPaymentId === razorpayPaymentId) {
        finalOrder = await prisma.order.findUnique({
          where: { id: order.id },
          include: { items: true },
        });
      } else {
        finalOrder = await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: 'PAID',
            status: 'CONFIRMED',
            paymentMethod: 'ONLINE',
            razorpayOrderId,
            razorpayPaymentId,
            razorpaySignature,
            statusHistory: {
              create: [
                {
                  status: 'CONFIRMED',
                  notes: `Payment of ₹${Number(order.total).toLocaleString(
                    'en-IN'
                  )} verified successfully via Razorpay (Payment ID: ${razorpayPaymentId}).`,
                },
              ],
            },
          },
          include: {
            items: true,
          },
        });
        sendOrderEmails({ order: finalOrder, items: finalOrder.items }).catch(() => {});
      }
    }

    if (process.env.NIMBUSPOST_AUTO_BOOK === 'true' || process.env.NODE_ENV === 'test') {
      try {
        finalOrder = await createShipmentForOrder(finalOrder.id);
      } catch (shipErr) {
        console.warn('[Payment Verify Shipment Note]: Could not auto-book shipment:', shipErr.message);
      }
    }

    // Trigger non-blocking GST Tax Invoice PDF generation & customer email dispatch
    triggerAsyncInvoicePipeline(finalOrder.id);

    return sendSuccess(res, {
      message: 'Payment verified and order confirmed successfully!',
      data: {
        orderNumber: finalOrder.orderNumber,
        status: finalOrder.status,
        paymentStatus: finalOrder.paymentStatus,
        paymentMethod: finalOrder.paymentMethod,
        razorpayPaymentId: finalOrder.razorpayPaymentId,
        subtotal: Number(finalOrder.subtotal),
        discountAmount: Number(finalOrder.discountAmount),
        deliveryCharge: Number(finalOrder.deliveryCharge),
        total: Number(finalOrder.total),
        trackingNumber: finalOrder.trackingNumber,
        awbCode: finalOrder.awbCode,
        trackingUrl: finalOrder.trackingUrl,
        shipmentStatus: finalOrder.shipmentStatus,
        estimatedDelivery: finalOrder.estimatedDelivery,
      },
    });
  } catch (error) {
    next(error);
  }
};
