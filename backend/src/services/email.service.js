import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import nodemailer from 'nodemailer';
import prisma from '../config/prisma.js';
import { formatPaiseINR } from '../utils/gstCalculator.js';
import {
  getOrInitStoreSettings,
  resolveSafeInvoicePdfPath,
  sanitizeInvoiceFilename,
} from './invoice.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');

let transporter = null;

function getTransporter() {
  if (!transporter && process.env.EMAIL_USER && process.env.EMAIL_PASSWORD) {
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT, 10) || 587,
      secure: parseInt(process.env.EMAIL_PORT, 10) === 465,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });
  }
  return transporter;
}

function resolveLogoFile(logoPath) {
  const candidates = [
    logoPath,
    path.resolve(REPO_ROOT, String(logoPath || '').replace(/^\/+/, '')),
    path.resolve(REPO_ROOT, 'frontend/public/logo/muskan-logo.png'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

/**
 * Send order confirmation email to customer & alert to admin
 * Fails gracefully without throwing
 */
export async function sendOrderEmails({ order, items = [] }) {
  const mailer = getTransporter();
  if (!mailer) {
    console.log(`[Email] Mailer not configured. Skipping email dispatch for order ${order.orderNumber}.`);
    return;
  }

  const isPaid = String(order.paymentStatus || '').toUpperCase() === 'PAID';
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const myOrdersUrl = `${frontendUrl}/account?tab=orders`;
  const trackOrderUrl = `${frontendUrl}/track-order?orderNumber=${encodeURIComponent(
    order.orderNumber || ''
  )}&phone=${encodeURIComponent(order.customerPhone || '')}`;

  let recipientEmail = order.customerEmail || order.customer?.email || null;
  let customerAllowsOrderEmail = order.customer?.notifyEmailOrders !== false;
  if (order.customerId) {
    try {
      const cust = await prisma.customer.findUnique({
        where: { id: order.customerId },
        select: { email: true, notifyEmailOrders: true },
      });
      if (!recipientEmail) {
        recipientEmail = cust?.email || null;
      }
      if (cust && cust.notifyEmailOrders === false) {
        customerAllowsOrderEmail = false;
      }
    } catch {}
  }
  if (!customerAllowsOrderEmail) {
    console.log(`[Email] Customer opted out of order emails for order ${order.orderNumber}. Skipping customer email.`);
    recipientEmail = null;
  }

  const itemsListHtml = (items || [])
    .map(
      (item) => `
      <tr>
        <td style="padding: 10px 8px; border-bottom: 1px solid #F3DCE3;">
          <strong style="color: #1F1619;">${item.productName}</strong><br/>
          <small style="color: #6B535D;">Color: ${item.colorName || 'Classic'} | Size: ${item.sizeName || 'Free'} | SKU: ${item.productSku || '—'}</small>
        </td>
        <td style="padding: 10px 8px; border-bottom: 1px solid #F3DCE3; text-align: center; color: #1F1619;">${item.quantity}</td>
        <td style="padding: 10px 8px; border-bottom: 1px solid #F3DCE3; text-align: right; color: #1F1619; font-weight: 600;">₹${Number(item.subtotal).toLocaleString('en-IN')}</td>
      </tr>
    `
    )
    .join('');

  // 1. Customer Email (if email available on order or linked customer account)
  if (recipientEmail) {
    const subjectLine = isPaid
      ? `Order Confirmed & Payment Successful: #${order.orderNumber} - Muskan Collection`
      : `Order Received: #${order.orderNumber} - Muskan Collection`;

    const customerMailOptions = {
      from: `"Muskan Collection" <${process.env.EMAIL_USER}>`,
      to: recipientEmail,
      subject: subjectLine,
      html: `
        <div style="background-color: #FDF2F5; padding: 24px 12px; font-family: Georgia, Arial, sans-serif;">
          <div style="max-width: 600px; margin: auto; background: #FFFFFF; padding: 24px; border: 1px solid #F3DCE3; border-radius: 12px;">
            <div style="text-align: center; padding-bottom: 16px; border-bottom: 2px solid #C2185B;">
              <h1 style="color: #78172F; margin: 0; font-size: 24px; letter-spacing: 2px;">MUSKAN COLLECTION</h1>
              <p style="color: #8C4A5E; margin: 4px 0 0; font-style: italic; font-size: 13px;">Elegance in Every Thread · Since 2002</p>
            </div>

            ${
              isPaid
                ? `<div style="margin-top: 18px; padding: 14px 16px; border-radius: 10px; background: #FDF2F5; border: 1px solid #FBCFE8;">
                    <p style="margin: 0; font-size: 14px; font-weight: 700; color: #C2185B;">
                      ✓ Payment Successful &amp; Order Confirmed
                    </p>
                    <p style="margin: 6px 0 0; font-size: 12px; color: #4A2030;">
                      Order <strong>#${order.orderNumber}</strong> · Paid Online via Razorpay
                      ${order.razorpayPaymentId ? ` · Payment ID: <span style="font-family: monospace;">${order.razorpayPaymentId}</span>` : ''}
                    </p>
                  </div>`
                : ''
            }

            <h2 style="color: #1F1619; font-size: 18px; margin-top: 20px;">Dear ${order.customerName},</h2>
            <p style="color: #4A373E; line-height: 1.6; font-size: 14px;">
              ${
                isPaid
                  ? `Thank you for shopping with Muskan Collection! We have received your online payment of <strong>₹${Number(order.total).toLocaleString('en-IN')}</strong> and your order <strong>#${order.orderNumber}</strong> is now confirmed. We will notify you with tracking updates once dispatched.`
                  : `Thank you for shopping with Muskan Collection. We have received your order <strong>#${order.orderNumber}</strong>.`
              }
            </p>

            <table style="width: 100%; border-collapse: collapse; margin: 18px 0;">
              <thead>
                <tr style="background: #FDF2F5; color: #8C4A5E;">
                  <th style="padding: 9px 8px; text-align: left; font-size: 12px; border-bottom: 1px solid #F3DCE3;">Item</th>
                  <th style="padding: 9px 8px; text-align: center; font-size: 12px; border-bottom: 1px solid #F3DCE3;">Qty</th>
                  <th style="padding: 9px 8px; text-align: right; font-size: 12px; border-bottom: 1px solid #F3DCE3;">Price</th>
                </tr>
              </thead>
              <tbody>
                ${itemsListHtml}
              </tbody>
            </table>

            <div style="background: #FDF2F5; border: 1px solid #F3DCE3; border-radius: 8px; padding: 12px 16px; text-align: right; color: #1F1619; font-size: 13px;">
              <p style="margin: 4px 0;">Subtotal: ₹${Number(order.subtotal).toLocaleString('en-IN')}</p>
              ${Number(order.discountAmount) > 0 ? `<p style="margin: 4px 0; color: #C2185B;">Discount: -₹${Number(order.discountAmount).toLocaleString('en-IN')}</p>` : ''}
              <p style="margin: 4px 0;">Delivery: ${Number(order.deliveryCharge) === 0 ? 'Free' : `₹${Number(order.deliveryCharge).toLocaleString('en-IN')}`}</p>
              <h3 style="color: #C2185B; margin: 8px 0 0; font-size: 16px;">${isPaid ? 'Total Paid' : 'Total Amount'}: ₹${Number(order.total).toLocaleString('en-IN')}</h3>
            </div>

            <div style="margin-top: 16px; font-size: 12px; color: #4A373E; line-height: 1.5;">
              <strong style="color: #1F1619;">Shipping To:</strong><br/>
              ${order.shippingAddress || ''}, ${order.city || ''}, ${order.state || ''} - ${order.pincode || ''}<br/>
              Phone: ${order.customerPhone || ''}
            </div>

            <div style="text-align: center; margin: 22px 0 10px;">
              <a href="${trackOrderUrl}" style="display: inline-block; background-color: #C2185B; color: #FFFFFF; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 11px 20px; border-radius: 8px; margin-right: 8px;">
                Track Order
              </a>
              <a href="${myOrdersUrl}" style="display: inline-block; background-color: #78172F; color: #FFFFFF; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; padding: 11px 20px; border-radius: 8px;">
                View My Orders
              </a>
            </div>

            <p style="color: #8C4A5E; font-size: 11px; margin-top: 24px; border-top: 1px solid #F3DCE3; padding-top: 12px; text-align: center;">
              2nd Floor, Azad Chowk, Bhilwara, Rajasthan 311001 · Muskan Collection
            </p>
          </div>
        </div>
      `,
    };

    mailer.sendMail(customerMailOptions).catch((err) => {
      console.error('[Email Error] Failed to send customer order confirmation:', err.message);
    });
  }

  // 2. Admin Alert
  const adminNotify = process.env.ADMIN_NOTIFY_EMAIL || 'admin@muskancollection.com';
  const adminMailOptions = {
    from: `"Muskan Store Bot" <${process.env.EMAIL_USER}>`,
    to: adminNotify,
    subject: isPaid
      ? `✅ Paid Order Confirmed: ${order.orderNumber} - ₹${Number(order.total).toLocaleString('en-IN')}`
      : `🚨 New Order Alert: ${order.orderNumber} - ₹${Number(order.total).toLocaleString('en-IN')}`,
    html: `
      <div style="font-family: sans-serif; padding: 20px;">
        <h2>${isPaid ? 'Paid Order Confirmed' : 'New Order Placed'}: ${order.orderNumber}</h2>
        <p><strong>Customer:</strong> ${order.customerName} (${order.customerPhone})</p>
        <p><strong>City / PIN:</strong> ${order.city}, ${order.state} - ${order.pincode}</p>
        <p><strong>Payment Status:</strong> ${order.paymentStatus || 'PENDING'}${order.razorpayPaymentId ? ` (${order.razorpayPaymentId})` : ''}</p>
        <p><strong>Total:</strong> ₹${Number(order.total).toLocaleString('en-IN')}</p>
        <p>Please log in to the Muskan Collection Admin Panel to arrange dispatch.</p>
      </div>
    `,
  };

  mailer.sendMail(adminMailOptions).catch((err) => {
    console.error('[Email Error] Failed to send admin order alert:', err.message);
  });
}

/**
 * Send official GST Tax Invoice PDF email to customer.
 * Updates Invoice emailStatus / emailAttempts / emailSentAt / lastError cleanly.
 */
export async function sendInvoiceEmail(invoiceId) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { order: true },
  });

  if (!invoice) {
    throw new Error(`Invoice not found (${invoiceId})`);
  }

  const customer = invoice.customerSnapshot || {};
  const toEmail = invoice.order?.customerEmail || customer.email;

  if (!toEmail) {
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        emailStatus: 'FAILED',
        lastError: 'No customer email address on order.',
      },
    });
    return { sent: false, reason: 'No customer email' };
  }

  const mailer = getTransporter();
  if (!mailer) {
    const errMsg = 'SMTP credentials (EMAIL_USER/EMAIL_PASSWORD) not configured.';
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        emailStatus: 'FAILED',
        emailAttempts: { increment: 1 },
        lastError: errMsg,
      },
    });
    throw new Error(errMsg);
  }

  const storeSettings = await getOrInitStoreSettings();
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const myOrdersUrl = `${frontendUrl}/account?tab=orders`;
  const trackOrderUrl = `${frontendUrl}/track-order?orderNumber=${encodeURIComponent(
    customer.orderNumber || invoice.order?.orderNumber || ''
  )}&phone=${encodeURIComponent(customer.phone || invoice.order?.customerPhone || '')}`;

  const shipping = invoice.shippingAddressSnapshot || {};
  const items = invoice.itemsSnapshot || [];
  const absPdfPath = invoice.pdfPath ? resolveSafeInvoicePdfPath(invoice.pdfPath) : null;
  const pdfExists = Boolean(absPdfPath && fs.existsSync(absPdfPath));
  const logoFile = resolveLogoFile(storeSettings.logoPath);

  const itemRowsHtml = items
    .map(
      (item) => `
      <tr>
        <td style="padding: 10px 8px; border-bottom: 1px solid #E8E2D8; color: #1A1817; font-size: 13px;">
          <strong>${item.productName}</strong>
          <div style="color: #5C554E; font-size: 12px; margin-top: 2px;">
            ${item.colorName ? `${item.colorName} · ` : ''}Size ${item.sizeName || 'Free'} · HSN ${item.hsnCode || '6204'}
          </div>
        </td>
        <td style="padding: 10px 8px; border-bottom: 1px solid #E8E2D8; text-align: center; color: #1A1817; font-size: 13px;">
          ${item.quantity}
        </td>
        <td style="padding: 10px 8px; border-bottom: 1px solid #E8E2D8; text-align: right; color: #111111; font-weight: 600; font-size: 13px;">
          ${formatPaiseINR(item.lineAmountPaise)}
        </td>
      </tr>
    `
    )
    .join('');

  const itemRowsText = items
    .map(
      (item) =>
        `- ${item.productName} (${item.colorName || 'Classic'}, Size ${item.sizeName || 'Free'}) x${item.quantity}: ${formatPaiseINR(item.lineAmountPaise)}`
    )
    .join('\n');

  const safePdfFilename = `Invoice-${sanitizeInvoiceFilename(invoice.invoiceNumber)}.pdf`;
  const attachments = [];
  if (pdfExists) {
    attachments.push({
      filename: safePdfFilename,
      path: absPdfPath,
      contentType: 'application/pdf',
    });
  }
  if (logoFile) {
    attachments.push({
      filename: 'muskan-logo.jpg',
      path: logoFile,
      cid: 'mc-brand-logo',
    });
  }

  const invoiceDateStr = new Date(invoice.invoiceDate).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const htmlBody = `
    <div style="background-color: #FAF7F2; padding: 28px 16px; font-family: Georgia, 'Times New Roman', serif; color: #171717;">
      <div style="max-width: 620px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E2DBD0; border-radius: 12px; overflow: hidden;">
        <div style="background-color: #0A0908; padding: 24px; text-align: center; border-bottom: 2px solid #D4AF37;">
          ${
            logoFile
              ? `<img src="cid:mc-brand-logo" alt="Muskan Collection" width="56" height="56" style="border-radius: 50%; border: 1px solid #D4AF37; display: inline-block; margin-bottom: 10px;" />`
              : ''
          }
          <h1 style="margin: 0; font-size: 24px; letter-spacing: 3px; color: #D4AF37; font-weight: 600;">
            ${storeSettings.businessName || 'MUSKAN COLLECTION'}
          </h1>
          <p style="margin: 6px 0 0; font-family: Arial, sans-serif; font-size: 11px; letter-spacing: 3px; color: #BDB5A8; text-transform: uppercase;">
            Invoice · ${invoice.invoiceNumber}
          </p>
        </div>

        <div style="padding: 28px 24px; font-family: Arial, sans-serif;">
          <p style="margin: 0 0 12px; font-size: 15px; color: #111111;">
            Namaste <strong>${customer.name || 'Valued Patron'}</strong>,
          </p>
          <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.65; color: #4A443D;">
            Thank you for choosing Muskan Collection. Your official Invoice
            <strong>${invoice.invoiceNumber}</strong> (dated ${invoiceDateStr}) for Order
            <strong>#${customer.orderNumber || ''}</strong> is attached as a PDF to this email.
          </p>

          <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px;">
            <thead>
              <tr style="background-color: #F4EFE6;">
                <th style="padding: 9px 8px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #111111; border-bottom: 1px solid #D4AF37;">Item</th>
                <th style="padding: 9px 8px; text-align: center; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #111111; border-bottom: 1px solid #D4AF37;">Qty</th>
                <th style="padding: 9px 8px; text-align: right; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #111111; border-bottom: 1px solid #D4AF37;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemRowsHtml}
            </tbody>
          </table>

          <div style="background-color: #FAF7F2; border: 1px solid #E2DBD0; border-radius: 8px; padding: 14px 16px; margin-bottom: 20px; font-size: 13px;">
            <table style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 3px 0; color: #5C554E;">Subtotal (Incl. GST)</td>
                <td style="padding: 3px 0; text-align: right; color: #111111;">${formatPaiseINR(invoice.subtotalPaise)}</td>
              </tr>
              ${
                Number(invoice.discountPaise) > 0
                  ? `<tr><td style="padding: 3px 0; color: #C2185B;">Discount</td><td style="padding: 3px 0; text-align: right; color: #C2185B;">-${formatPaiseINR(invoice.discountPaise)}</td></tr>`
                  : ''
              }
              <tr>
                <td style="padding: 3px 0; color: #5C554E;">Shipping</td>
                <td style="padding: 3px 0; text-align: right; color: #111111;">${
                  Number(invoice.shippingPaise) > 0 ? formatPaiseINR(invoice.shippingPaise) : 'Free'
                }</td>
              </tr>
              <tr>
                <td style="padding: 3px 0; color: #5C554E;">Includes GST</td>
                <td style="padding: 3px 0; text-align: right; color: #111111;">${formatPaiseINR(invoice.gstTotalPaise)}</td>
              </tr>
              <tr>
                <td style="padding: 8px 0 0; border-top: 1px solid #D4AF37; font-size: 15px; font-weight: 700; color: #111111;">Net Amount</td>
                <td style="padding: 8px 0 0; border-top: 1px solid #D4AF37; text-align: right; font-size: 15px; font-weight: 700; color: #C2185B;">${formatPaiseINR(invoice.netAmountPaise)}</td>
              </tr>
            </table>
          </div>

          <div style="margin-bottom: 24px; font-size: 13px; color: #4A443D;">
            <strong style="color: #111111; display: block; margin-bottom: 4px;">Shipping Address</strong>
            ${shipping.address || ''}<br/>
            ${shipping.city || ''}, ${shipping.state || ''} - ${shipping.pincode || ''}
          </div>

          <div style="text-align: center; margin: 26px 0 18px;">
            <a href="${myOrdersUrl}" style="display: inline-block; background-color: #C2185B; color: #FFFFFF; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; padding: 12px 22px; border-radius: 6px; margin-right: 8px;">
              Download Invoice (Login Required)
            </a>
            <a href="${trackOrderUrl}" style="display: inline-block; background-color: #111111; color: #F5F1EA; text-decoration: none; font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; padding: 12px 22px; border-radius: 6px;">
              Track Order
            </a>
          </div>

          <p style="margin: 18px 0 0; font-size: 12px; color: #5C554E; text-align: center;">
            Need assistance? Call us at ${storeSettings.phone1}${
              storeSettings.phone2 ? ` / ${storeSettings.phone2}` : ''
            }.
          </p>
        </div>

        <div style="background-color: #0A0908; padding: 16px 24px; text-align: center; color: #A9A195; font-family: Arial, sans-serif; font-size: 11px; border-top: 1px solid rgba(212,175,55,0.25);">
          ${storeSettings.businessName} · ${storeSettings.address}, ${storeSettings.city} - ${storeSettings.pincode} · GSTIN: ${storeSettings.gstin}
        </div>
      </div>
    </div>
  `;

  const textBody = [
    `Namaste ${customer.name || 'Valued Patron'},`,
    '',
    `Your Invoice ${invoice.invoiceNumber} (${invoiceDateStr}) for Order #${
      customer.orderNumber || ''
    } is attached.`,
    '',
    'Order Summary:',
    itemRowsText,
    '',
    `Includes GST: ${formatPaiseINR(invoice.gstTotalPaise)}`,
    `Net Amount: ${formatPaiseINR(invoice.netAmountPaise)}`,
    '',
    `Shipping Address: ${shipping.address || ''}, ${shipping.city || ''}, ${shipping.state || ''} - ${
      shipping.pincode || ''
    }`,
    '',
    `Download Invoice (requires login): ${myOrdersUrl}`,
    `Track Order: ${trackOrderUrl}`,
    '',
    `${storeSettings.businessName} | GSTIN: ${storeSettings.gstin} | Tel: ${storeSettings.phone1}`,
  ].join('\n');

  try {
    await mailer.sendMail({
      from: `"${storeSettings.businessName || 'Muskan Collection'}" <${process.env.EMAIL_USER}>`,
      to: toEmail,
      subject: `Invoice ${invoice.invoiceNumber} — Order #${
        customer.orderNumber || ''
      } | ${storeSettings.businessName || 'Muskan Collection'}`,
      text: textBody,
      html: htmlBody,
      attachments,
    });

    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        emailStatus: 'SENT',
        emailAttempts: { increment: 1 },
        emailSentAt: new Date(),
        lastError: null,
      },
    });

    return { sent: true, to: toEmail };
  } catch (err) {
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        emailStatus: 'FAILED',
        emailAttempts: { increment: 1 },
        lastError: err.message,
      },
    });
    throw err;
  }
}

/**
 * Send non-blocking shipping milestone updates (Shipped, Picked Up, In Transit, Out for Delivery, Delivered, NDR, Returned).
 */
export async function sendShippingMilestoneEmail({
  order,
  shipmentStatus,
  location = '',
  remarks = '',
}) {
  const mailer = getTransporter();
  if (!mailer || !order?.customerEmail) return { skipped: true };

  const labelMap = {
    AWB_ASSIGNED: 'Shipment Booked',
    PICKUP_SCHEDULED: 'Pickup Scheduled',
    PICKED_UP: 'Picked Up by Courier',
    IN_TRANSIT: 'Package In Transit',
    OUT_FOR_DELIVERY: 'Out for Delivery Today',
    DELIVERED: 'Order Delivered',
    NDR: 'Delivery Attempt Issue (NDR)',
    RTO_INITIATED: 'Return to Origin Initiated',
    RTO_DELIVERED: 'Order Returned',
  };

  const statusTitle = labelMap[shipmentStatus] || shipmentStatus.replace(/_/g, ' ');
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const trackUrl = `${frontendUrl}/track-order?orderNumber=${encodeURIComponent(order.orderNumber)}&phone=${encodeURIComponent(order.customerPhone || '')}`;

  try {
    await mailer.sendMail({
      from: `"Muskan Collection Dispatch" <${process.env.EMAIL_USER}>`,
      to: order.customerEmail,
      subject: `${statusTitle} — Order #${order.orderNumber} | Muskan Collection`,
      html: `
        <div style="font-family: Arial, sans-serif; color: #1c1c1c; max-width: 580px; margin: 0 auto; border: 1px solid #e8e0d5; border-radius: 12px; padding: 24px;">
          <h2 style="margin-top: 0; font-family: Georgia, serif;">${statusTitle}</h2>
          <p>Dear ${order.customerName || 'Patron'},</p>
          <p>Your order <strong>#${order.orderNumber}</strong> has an update:</p>
          <div style="background: #f6f3ee; padding: 14px; border-radius: 8px; margin: 16px 0;">
            <p style="margin: 4px 0;"><strong>Status:</strong> ${statusTitle}</p>
            ${order.courier ? `<p style="margin: 4px 0;"><strong>Courier:</strong> ${order.courier}</p>` : ''}
            ${order.awbCode ? `<p style="margin: 4px 0;"><strong>AWB Number:</strong> ${order.awbCode}</p>` : ''}
            ${location ? `<p style="margin: 4px 0;"><strong>Location:</strong> ${location}</p>` : ''}
            ${remarks ? `<p style="margin: 4px 0;"><strong>Update:</strong> ${remarks}</p>` : ''}
          </div>
          <p><a href="${trackUrl}" style="display: inline-block; background: #111111; color: #ffffff; padding: 10px 18px; text-decoration: none; border-radius: 6px;">Track Your Order</a></p>
        </div>
      `,
    });
    return { sent: true };
  } catch (err) {
    console.warn(`[Email] Shipping milestone email skipped for ${order.orderNumber}:`, err.message);
    return { sent: false };
  }
}
