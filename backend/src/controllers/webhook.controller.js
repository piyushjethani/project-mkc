import crypto from 'crypto';
import prisma from '../config/prisma.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { processCourierWebhook, createShipmentForOrder } from '../services/courier.service.js';
import { sendShippingMilestoneEmail } from '../services/email.service.js';
import { verifyRazorpayWebhookSignature } from '../services/razorpay.service.js';
import { triggerAsyncInvoicePipeline } from '../services/invoiceWorker.js';
import { sendOrderEmails } from '../services/email.service.js';
import {
  getWhatsappConfig,
  normalizeWhatsappPhone,
  parseWhatsappWebhookEvents,
  verifyWhatsappWebhookSignature,
} from '../services/whatsapp.service.js';

function verifyWebhookSecret(req) {
  const configuredSecret =
    process.env.NIMBUSPOST_WEBHOOK_SECRET?.trim() ||
    process.env.COURIER_WEBHOOK_SECRET?.trim();

  if (!configuredSecret) {
    // Fail closed in production; allow explicit dev-only opt-in.
    return process.env.NODE_ENV !== 'production' && process.env.ALLOW_INSECURE_WEBHOOKS === 'true';
  }

  const authHeader = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : req.headers.authorization;

  const providedSecret =
    req.headers['x-nimbus-signature'] ||
    req.headers['x-nimbuspost-token'] ||
    req.headers['x-api-key'] ||
    req.headers['x-webhook-token'] ||
    authHeader;

  if (!providedSecret) return false;
  try {
    const a = Buffer.from(String(providedSecret));
    const b = Buffer.from(String(configuredSecret));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/**
 * POST /api/webhooks/nimbuspost & POST /api/webhooks/courier
 * Authenticated Webhook Receiver for NimbusPost tracking, NDR, and RTO status updates.
 */
export const handleCourierWebhook = async (req, res, next) => {
  try {
    if (!verifyWebhookSecret(req)) {
      return sendError(res, {
        message: 'Unauthorized webhook signature/token.',
        statusCode: 401,
      });
    }

    const result = await processCourierWebhook(req.body);

    if (!result.matched) {
      return sendError(res, {
        message: result.reason || 'Order not matched for webhook update.',
        statusCode: 404,
      });
    }

    if (!result.duplicateSkipped && result.orderNumber) {
      const order = await prisma.order.findUnique({
        where: { orderNumber: result.orderNumber },
      });
      if (order) {
        sendShippingMilestoneEmail({
          order,
          shipmentStatus: result.shipmentStatus,
          location: result.location,
        }).catch(() => {});
      }
    }

    return sendSuccess(res, {
      message: result.duplicateSkipped
        ? 'Duplicate webhook event ignored idempotently.'
        : 'NimbusPost webhook status processed successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/webhooks/razorpay
 * Verified Razorpay payment webhook handler (verifies X-Razorpay-Signature HMAC-SHA256 before updating DB)
 */
export const handleRazorpayWebhook = async (req, res, next) => {
  try {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf-8');

    const isValid = verifyRazorpayWebhookSignature({ rawBody, signature });
    if (!isValid) {
      return sendError(res, {
        message: 'Invalid Razorpay webhook signature.',
        statusCode: 401,
      });
    }

    const eventName = String(req.body?.event || '').trim();
    const paymentEntity = req.body?.payload?.payment?.entity || null;
    const orderEntity = req.body?.payload?.order?.entity || null;

    const rzpOrderId = paymentEntity?.order_id || orderEntity?.id || null;
    const rzpPaymentId = paymentEntity?.id || null;
    const notesOrderNumber =
      paymentEntity?.notes?.orderNumber || orderEntity?.notes?.orderNumber || orderEntity?.receipt || null;

    if (!rzpOrderId && !notesOrderNumber) {
      return sendSuccess(res, {
        message: 'Webhook signature verified (no order reference present).',
        data: { event: eventName, processed: false },
      });
    }

    const order = await prisma.order.findFirst({
      where: {
        OR: [
          rzpOrderId ? { razorpayOrderId: rzpOrderId } : undefined,
          notesOrderNumber ? { orderNumber: String(notesOrderNumber) } : undefined,
        ].filter(Boolean),
      },
    });

    if (!order) {
      return sendSuccess(res, {
        message: 'Webhook signature verified (order not yet recorded).',
        data: { event: eventName, razorpayOrderId: rzpOrderId, processed: false },
      });
    }

    if (eventName === 'payment.captured' || eventName === 'order.paid') {
      if (order.paymentStatus !== 'PAID') {
        const paidOrder = await prisma.order.update({
          where: { id: order.id },
          data: {
            paymentStatus: 'PAID',
            status: 'CONFIRMED',
            paymentMethod: 'ONLINE',
            ...(rzpOrderId ? { razorpayOrderId: rzpOrderId } : {}),
            ...(rzpPaymentId ? { razorpayPaymentId: rzpPaymentId } : {}),
            statusHistory: {
              create: [
                {
                  status: 'CONFIRMED',
                  notes: `Razorpay webhook (${eventName}) verified payment${rzpPaymentId ? ` (Payment ID: ${rzpPaymentId})` : ''}.`,
                },
              ],
            },
          },
          include: {
            items: true,
          },
        });

        sendOrderEmails({ order: paidOrder, items: paidOrder.items }).catch(() => {});
        if (process.env.NIMBUSPOST_AUTO_BOOK === 'true') {
          createShipmentForOrder(order.id).catch(() => {});
        }
        triggerAsyncInvoicePipeline(order.id);
      }

      return sendSuccess(res, {
        message: 'Razorpay payment webhook verified and order marked as paid.',
        data: { event: eventName, orderNumber: order.orderNumber, paymentStatus: 'PAID' },
      });
    }

    if (eventName === 'payment.failed' && order.paymentStatus === 'PENDING') {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'FAILED' },
      });
    }

    return sendSuccess(res, {
      message: 'Razorpay webhook event verified.',
      data: { event: eventName, orderNumber: order.orderNumber, processed: true },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/webhooks/whatsapp
 * Official Meta WhatsApp Cloud API hub challenge verification
 */
export const verifyWhatsappWebhookChallenge = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const { webhookVerifyToken } = getWhatsappConfig();

  if (mode === 'subscribe' && webhookVerifyToken && token === webhookVerifyToken) {
    return res.status(200).send(String(challenge || ''));
  }
  return res.status(403).send('Forbidden');
};

/**
 * POST /api/webhooks/whatsapp
 * Official Meta WhatsApp Cloud API delivery statuses & STOP opt-out processor
 */
export const handleWhatsappWebhookEvent = async (req, res, next) => {
  try {
    const signatureHeader = req.headers['x-hub-signature-256'];
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf-8');
    if (!verifyWhatsappWebhookSignature({ rawBody, signatureHeader })) {
      return sendError(res, { message: 'Invalid WhatsApp webhook signature.', statusCode: 401 });
    }

    const { statusUpdates, optOutNumbers } = parseWhatsappWebhookEvents(req.body);
    const touchedCampaignIds = new Set();

    for (const st of statusUpdates) {
      const recipient = await prisma.marketingCampaignRecipient.findFirst({
        where: { providerMessageId: st.providerMessageId },
      });
      if (!recipient) continue;
      touchedCampaignIds.add(recipient.campaignId);

      const updateData = {};
      if (st.status === 'delivered') {
        updateData.status = 'DELIVERED';
        updateData.deliveredAt = recipient.deliveredAt || st.timestamp;
      } else if (st.status === 'read') {
        updateData.status = 'READ';
        updateData.deliveredAt = recipient.deliveredAt || st.timestamp;
        updateData.readAt = recipient.readAt || st.timestamp;
      } else if (st.status === 'failed') {
        updateData.status = 'FAILED';
        updateData.errorMessage = st.errorMessage || 'WhatsApp delivery failed';
      } else if (st.status === 'sent') {
        updateData.status = recipient.status === 'PENDING' ? 'SENT' : recipient.status;
        updateData.sentAt = recipient.sentAt || st.timestamp;
      }

      if (Object.keys(updateData).length > 0) {
        await prisma.marketingCampaignRecipient.update({
          where: { id: recipient.id },
          data: updateData,
        });
      }

      await prisma.notificationDeliveryLog.create({
        data: {
          campaignId: recipient.campaignId,
          recipientId: recipient.id,
          customerId: recipient.customerId,
          channel: 'WHATSAPP',
          provider: 'WHATSAPP_CLOUD',
          eventType: st.status.toUpperCase(),
          providerMessageId: st.providerMessageId,
          detail: st.errorMessage || `WhatsApp status: ${st.status}`,
          rawPayload: st.raw,
        },
      });
    }

    for (const rawNum of optOutNumbers) {
      const last10 = String(rawNum).replace(/\D/g, '').slice(-10);
      const norm = normalizeWhatsappPhone(rawNum);
      await prisma.customer.updateMany({
        where: {
          OR: [
            ...(last10 ? [{ phone: { endsWith: last10 } }] : []),
            ...(norm ? [{ whatsappNumber: norm }] : []),
          ],
        },
        data: {
          whatsappOptOutAt: new Date(),
          notifyWhatsappNewProduct: false,
          notifyWhatsappNewOffer: false,
          notifyWhatsappPromo: false,
        },
      });
    }

    for (const cId of touchedCampaignIds) {
      const grouped = await prisma.marketingCampaignRecipient.groupBy({
        by: ['status'],
        where: { campaignId: cId },
        _count: { _all: true },
      });
      let delivered = 0;
      let failed = 0;
      for (const g of grouped) {
        if (['DELIVERED', 'READ', 'OPENED', 'CLICKED'].includes(g.status)) delivered += g._count._all;
        if (g.status === 'FAILED') failed += g._count._all;
      }
      await prisma.marketingCampaign.update({
        where: { id: cId },
        data: { deliveredCount: delivered, failedCount: failed },
      });
    }

    return sendSuccess(res, {
      message: 'WhatsApp webhook processed.',
      data: { statusesProcessed: statusUpdates.length, optOutsProcessed: optOutNumbers.length },
    });
  } catch (error) {
    next(error);
  }
};

function verifySvixSignature(req, secret) {
  if (!String(secret || '').startsWith('whsec_')) return false;
  const id = req.headers['svix-id'];
  const timestamp = req.headers['svix-timestamp'];
  const signatures = req.headers['svix-signature'];
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf-8');
  if (!id || !timestamp || !signatures || !rawBody) return false;

  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) return false;

  let key;
  try {
    key = Buffer.from(String(secret).slice(6), 'base64');
  } catch {
    return false;
  }
  if (!key.length) return false;

  const signed = Buffer.concat([Buffer.from(`${id}.${timestamp}.`), Buffer.from(rawBody)]);
  const expected = `v1,${crypto.createHmac('sha256', key).update(signed).digest('base64')}`;
  return String(signatures)
    .split(/\s+/)
    .filter(Boolean)
    .some((candidate) => {
      try {
        const a = Buffer.from(candidate);
        const b = Buffer.from(expected);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
      } catch {
        return false;
      }
    });
}

/**
 * POST /api/webhooks/email
 * Resend / Email provider delivery, open, click, bounce tracking webhook
 */
export const handleEmailMarketingWebhook = async (req, res, next) => {
  try {
    const secret = process.env.EMAIL_WEBHOOK_SECRET?.trim();
    if (!secret) {
      if (process.env.NODE_ENV === 'production' || process.env.ALLOW_INSECURE_WEBHOOKS !== 'true') {
        return sendError(res, { message: 'Email webhook is not configured.', statusCode: 503 });
      }
    } else {
      const ok = verifySvixSignature(req, secret) || (() => {
        const provided = req.headers['x-webhook-secret'];
        if (typeof provided !== 'string' || !provided) return false;
        try {
          const a = Buffer.from(provided);
          const b = Buffer.from(secret);
          return a.length === b.length && crypto.timingSafeEqual(a, b);
        } catch {
          return false;
        }
      })();
      if (!ok) {
        return sendError(res, { message: 'Unauthorized email webhook.', statusCode: 401 });
      }
    }

    const eventType = String(req.body?.type || '').toLowerCase();
    const messageId =
      req.body?.data?.email_id || req.body?.data?.id || req.body?.messageId || null;

    if (messageId) {
      const recipient = await prisma.marketingCampaignRecipient.findFirst({
        where: { providerMessageId: String(messageId) },
      });
      if (recipient) {
        const now = new Date();
        const data = {};
        if (eventType.includes('delivered')) {
          data.status = 'DELIVERED';
          data.deliveredAt = recipient.deliveredAt || now;
        } else if (eventType.includes('opened')) {
          data.status = 'OPENED';
          data.openedAt = recipient.openedAt || now;
          data.deliveredAt = recipient.deliveredAt || now;
        } else if (eventType.includes('clicked')) {
          data.status = 'CLICKED';
          data.clickedAt = recipient.clickedAt || now;
          data.openedAt = recipient.openedAt || now;
        } else if (eventType.includes('bounced') || eventType.includes('complained') || eventType.includes('failed')) {
          data.status = 'FAILED';
          data.errorMessage = req.body?.data?.reason || eventType;
        }

        if (Object.keys(data).length > 0) {
          await prisma.marketingCampaignRecipient.update({
            where: { id: recipient.id },
            data,
          });
        }

        await prisma.notificationDeliveryLog.create({
          data: {
            campaignId: recipient.campaignId,
            recipientId: recipient.id,
            customerId: recipient.customerId,
            channel: 'EMAIL',
            provider: 'RESEND',
            eventType: eventType.toUpperCase() || 'WEBHOOK',
            providerMessageId: String(messageId),
            rawPayload: req.body,
          },
        });
      }
    }

    return sendSuccess(res, { message: 'Email webhook recorded.', data: { received: true } });
  } catch (error) {
    next(error);
  }
};
