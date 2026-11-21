import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
} from '../services/razorpay.service.js';

/**
 * GET /api/payment/config
 * Public: Exposes client-safe Razorpay Key ID
 */
export const getRazorpayConfig = async (req, res, next) => {
  try {
    return sendSuccess(res, {
      message: 'Razorpay configuration retrieved',
      data: {
        keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_SdJwqPowTwbC86',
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
 * POST /api/payment/create-order
 * Initiates Razorpay Order for an existing pending order
 */
export const createPaymentOrder = async (req, res, next) => {
  try {
    const { orderNumber } = req.body;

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

    const rzpOrder = await createRazorpayOrder({
      amount: Number(order.total),
      receipt: order.orderNumber,
      notes: {
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
      },
    });

    // Save Razorpay order ID to order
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
        keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_SdJwqPowTwbC86',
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
 * Cryptographically verifies Razorpay payment signature & confirms order
 */
export const verifyPayment = async (req, res, next) => {
  try {
    const {
      orderNumber,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    } = req.body;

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

    // Find and update the order
    const order = await prisma.order.findFirst({
      where: {
        OR: [
          orderNumber ? { orderNumber } : undefined,
          { razorpayOrderId },
        ].filter(Boolean),
      },
    });

    if (!order) {
      return sendError(res, {
        message: 'Associated order could not be located for payment confirmation.',
        statusCode: 404,
      });
    }

    const updatedOrder = await prisma.order.update({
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

    return sendSuccess(res, {
      message: 'Payment verified and order confirmed successfully!',
      data: {
        orderNumber: updatedOrder.orderNumber,
        status: updatedOrder.status,
        paymentStatus: updatedOrder.paymentStatus,
        paymentMethod: updatedOrder.paymentMethod,
        razorpayPaymentId: updatedOrder.razorpayPaymentId,
        total: Number(updatedOrder.total),
      },
    });
  } catch (error) {
    next(error);
  }
};
