import prisma from '../config/prisma.js';
import { sendMarketingEmail } from './marketingEmail.service.js';
import {
  emitAdminLowStockNotification,
  emitAdminLowStockUnreadCount,
} from './socket.service.js';

export const LOW_STOCK_THRESHOLD = 2;
export const LOW_STOCK_EMAIL_SUBJECT =
  '⚠️ Low Stock Alert! Product Quantity Below 2 - Muskan Collection';

const MAX_EMAIL_ATTEMPTS = 3;

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

/**
 * Resolve configured admin notification recipients from:
 * 1. Active Admin accounts in DB
 * 2. ADMIN_NOTIFY_EMAIL env var (supports comma-separated list)
 * 3. ShopSettings.email fallback only if neither above is configured
 */
export async function resolveAdminAlertRecipients() {
  const recipients = new Set();

  const activeAdmins = await prisma.admin
    .findMany({
      where: { isActive: true },
      select: { email: true },
    })
    .catch(() => []);

  for (const adm of activeAdmins) {
    const clean = String(adm?.email || '').trim().toLowerCase();
    if (isValidEmail(clean)) recipients.add(clean);
  }

  const envNotify = String(process.env.ADMIN_NOTIFY_EMAIL || '').trim();
  if (envNotify) {
    for (const part of envNotify.split(',')) {
      const clean = part.trim().toLowerCase();
      if (isValidEmail(clean)) recipients.add(clean);
    }
  }

  if (recipients.size === 0) {
    const shop = await prisma.shopSettings
      .findUnique({ where: { id: 'default' }, select: { email: true } })
      .catch(() => null);
    const clean = String(shop?.email || '').trim().toLowerCase();
    if (isValidEmail(clean)) recipients.add(clean);
  }

  return Array.from(recipients);
}

function resolvePublicImageUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
  return `${frontendUrl}${clean.startsWith('/') ? '' : '/'}${clean}`;
}

export function buildLowStockEmailContent(notification) {
  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const targetPath =
    notification.targetUrl ||
    `/admin/secure-panel-19x08/dashboard/inventory?search=${encodeURIComponent(notification.sku || '')}`;
  const manageUrl = /^https?:\/\//i.test(targetPath)
    ? targetPath
    : `${frontendUrl}${targetPath.startsWith('/') ? '' : '/'}${targetPath}`;

  const productName = escapeHtml(notification.productName);
  const sku = escapeHtml(notification.sku);
  const sizeName = escapeHtml(notification.sizeName);
  const colorName = escapeHtml(notification.colorName);
  const qty = Number(notification.stockQuantity ?? 0);
  const threshold = Number(notification.threshold ?? LOW_STOCK_THRESHOLD);
  const productImageUrl = resolvePublicImageUrl(notification.productImage);

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:0;background-color:#FDF2F5;font-family:Georgia,Arial,sans-serif;color:#1F1619;">
        <div style="max-width:600px;margin:24px auto;background:#FFFFFF;border:1px solid #F3DCE3;border-radius:14px;overflow:hidden;box-shadow:0 8px 24px rgba(120,23,47,0.08);">
          <div style="background:linear-gradient(135deg,#78172F 0%,#9E2140 100%);padding:22px 24px;text-align:center;">
            <h1 style="margin:0;color:#FFFFFF;font-size:22px;letter-spacing:2px;font-weight:700;">MUSKAN COLLECTION</h1>
            <p style="margin:4px 0 0;color:#F8D7E0;font-size:12px;letter-spacing:0.5px;">Automated Inventory Notification System</p>
          </div>

          <div style="padding:26px 24px;">
            <div style="background:#FFF1F2;border:1px solid #FECDD3;border-left:4px solid #E11D48;border-radius:10px;padding:12px 16px;margin-bottom:20px;">
              <p style="margin:0;font-size:14px;font-weight:700;color:#9F1239;">
                ⚠️ Critical Low Stock Alert — Quantity Below ${threshold}
              </p>
            </div>

            <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">Hello Admin,</p>
            <p style="margin:0 0 12px;font-size:14px;line-height:1.6;">
              This is an automated low-stock notification from Muskan Collection.
            </p>
            <p style="margin:0 0 18px;font-size:14px;line-height:1.6;">
              One of your products has reached a critically low inventory level.
            </p>

            <div style="background:#FDF8FA;border:1px solid #F3DCE3;border-radius:10px;padding:16px 18px;margin-bottom:22px;">
              <p style="margin:0 0 12px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#78172F;">
                Product Details
              </p>
              <table style="width:100%;border-collapse:collapse;font-size:13px;">
                <tr>
                  ${
                    productImageUrl
                      ? `<td style="width:96px;vertical-align:top;padding-right:14px;">
                           <img src="${escapeHtml(productImageUrl)}" alt="${productName}" width="84" height="106" style="display:block;width:84px;height:106px;object-fit:cover;border-radius:8px;border:1px solid #F3DCE3;background:#FFFFFF;" />
                         </td>`
                      : ''
                  }
                  <td style="vertical-align:top;">
                    <table style="width:100%;border-collapse:collapse;font-size:13px;">
                      <tr>
                        <td style="padding:5px 0;color:#6B535D;width:44%;">Product Name:</td>
                        <td style="padding:5px 0;font-weight:700;color:#1F1619;">${productName}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#6B535D;">Product SKU:</td>
                        <td style="padding:5px 0;font-family:monospace;font-weight:700;color:#1F1619;">${sku}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#6B535D;">Size:</td>
                        <td style="padding:5px 0;font-weight:600;color:#1F1619;">${sizeName}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#6B535D;">Color:</td>
                        <td style="padding:5px 0;font-weight:600;color:#1F1619;">${colorName}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#6B535D;">Available Quantity:</td>
                        <td style="padding:5px 0;font-weight:700;color:#E11D48;">${qty}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#6B535D;">Low Stock Threshold:</td>
                        <td style="padding:5px 0;font-weight:600;color:#1F1619;">${threshold}</td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </div>

            <p style="margin:0 0 22px;font-size:14px;line-height:1.6;">
              Please update the inventory and restock this product as soon as possible to avoid running out of stock.
            </p>

            <div style="text-align:center;margin:24px 0;">
              <a href="${escapeHtml(manageUrl)}" style="display:inline-block;background:#78172F;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:0.8px;padding:13px 26px;border-radius:10px;text-transform:uppercase;">
                MANAGE PRODUCT INVENTORY
              </a>
            </div>

            <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#4A373E;border-top:1px solid #F3DCE3;padding-top:16px;">
              Regards,<br/>
              <strong>Muskan Collection</strong><br/>
              Automated Inventory Notification System.
            </p>
          </div>
        </div>
      </body>
    </html>
  `;

  const text = [
    'Hello Admin,',
    '',
    'This is an automated low-stock notification from Muskan Collection.',
    '',
    'One of your products has reached a critically low inventory level.',
    '',
    'Product Details:',
    `- Product Name: ${notification.productName}`,
    `- Product SKU: ${notification.sku}`,
    `- Size: ${notification.sizeName}`,
    `- Color: ${notification.colorName}`,
    `- Available Quantity: ${qty}`,
    `- Low Stock Threshold: ${threshold}`,
    ...(productImageUrl ? [`- Product Image: ${productImageUrl}`] : []),
    '',
    'Please update the inventory and restock this product as soon as possible to avoid running out of stock.',
    '',
    `MANAGE PRODUCT INVENTORY: ${manageUrl}`,
    '',
    'Regards,',
    'Muskan Collection',
    'Automated Inventory Notification System.',
  ].join('\n');

  return { subject: LOW_STOCK_EMAIL_SUBJECT, html, text };
}

/**
 * Dispatch low-stock email reliably without throwing or sending duplicates.
 */
export async function sendLowStockAlertEmail(notificationId, { retryOnFailure = true } = {}) {
  try {
    const notificationRow = await prisma.adminLowStockNotification.findUnique({
      where: { id: notificationId },
      include: {
        product: {
          select: {
            images: {
              take: 1,
              orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
              select: { url: true },
            },
          },
        },
      },
    });
    const notification = notificationRow
      ? {
          ...notificationRow,
          productImage: notificationRow.product?.images?.[0]?.url || null,
        }
      : null;
    if (!notification || notification.emailStatus === 'SENT') {
      return { skipped: true, reason: 'already_sent_or_missing' };
    }
    if (notification.emailAttempts >= MAX_EMAIL_ATTEMPTS) {
      return { skipped: true, reason: 'max_attempts_reached' };
    }

    const recipients = await resolveAdminAlertRecipients();
    if (recipients.length === 0) {
      await prisma.adminLowStockNotification.update({
        where: { id: notification.id },
        data: {
          emailStatus: 'SKIPPED',
          emailError: 'No active admin email addresses configured.',
        },
      });
      return { sent: false, reason: 'no_recipients' };
    }

    // Atomically claim attempt slot so concurrent retries cannot double-send
    const claim = await prisma.adminLowStockNotification.updateMany({
      where: {
        id: notification.id,
        emailStatus: { in: ['PENDING', 'FAILED'] },
        emailAttempts: notification.emailAttempts,
      },
      data: {
        emailStatus: 'SENDING',
        emailAttempts: { increment: 1 },
        emailRecipient: recipients.join(', '),
      },
    });
    if (claim.count === 0) {
      return { skipped: true, reason: 'concurrent_claim' };
    }

    const { subject, html, text } = buildLowStockEmailContent(notification);
    const errors = [];
    let sentCount = 0;

    for (const to of recipients) {
      try {
        await sendMarketingEmail({ to, subject, html, text });
        sentCount += 1;
      } catch (err) {
        errors.push(`${to}: ${err?.message || 'Send failed'}`);
        console.error('[LowStockEmail] Failed sending to admin:', {
          notificationId: notification.id,
          to,
          error: err?.message,
        });
      }
    }

    if (sentCount > 0) {
      await prisma.adminLowStockNotification.update({
        where: { id: notification.id },
        data: {
          emailStatus: 'SENT',
          emailSentAt: new Date(),
          emailError: errors.length > 0 ? errors.join(' | ') : null,
        },
      });
      return { sent: true, sentCount, recipients };
    }

    const errorMessage = errors.join(' | ') || 'Email delivery failed';
    await prisma.adminLowStockNotification.update({
      where: { id: notification.id },
      data: {
        emailStatus: 'FAILED',
        emailError: errorMessage,
      },
    });

    const nextAttempt = notification.emailAttempts + 1;
    if (retryOnFailure && nextAttempt < MAX_EMAIL_ATTEMPTS) {
      const delayMs = nextAttempt === 1 ? 5000 : 15000;
      const timer = setTimeout(() => {
        sendLowStockAlertEmail(notification.id, { retryOnFailure: true }).catch(() => {});
      }, delayMs);
      if (typeof timer.unref === 'function') timer.unref();
    }

    return { sent: false, error: errorMessage };
  } catch (err) {
    console.error('[LowStockEmail] Unexpected error:', err?.message || err);
    return { sent: false, error: err?.message || 'Unexpected error' };
  }
}

/**
 * Evaluate low-stock state for one or more product variants AFTER stock updates commit.
 * - stock >= LOW_STOCK_THRESHOLD (2): resets lowStockAlertActive so future drops alert again.
 * - stock < LOW_STOCK_THRESHOLD (0 or 1): atomically claims alert cycle (false -> true),
 *   creates one persistent notification, emits real-time admin alert, and sends one email.
 */
export async function evaluateLowStockForVariants(variantIds = []) {
  const uniqueIds = Array.from(
    new Set((Array.isArray(variantIds) ? variantIds : [variantIds]).filter(Boolean))
  );
  if (uniqueIds.length === 0) return [];

  const results = [];

  for (const variantId of uniqueIds) {
    try {
      const variant = await prisma.productVariant.findUnique({
        where: { id: variantId },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              status: true,
              deletedAt: true,
              images: {
                take: 1,
                orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
                select: { url: true },
              },
            },
          },
          color: { select: { name: true } },
          size: { select: { name: true } },
        },
      });

      if (!variant || !variant.product || variant.product.deletedAt) {
        continue;
      }

      if (variant.stock >= LOW_STOCK_THRESHOLD) {
        if (variant.lowStockAlertActive) {
          await prisma.productVariant.updateMany({
            where: {
              id: variant.id,
              lowStockAlertActive: true,
              stock: { gte: LOW_STOCK_THRESHOLD },
            },
            data: {
              lowStockAlertActive: false,
              lowStockAlertTriggeredAt: null,
            },
          });
        }
        results.push({ variantId: variant.id, action: 'reset_or_ok', stock: variant.stock });
        continue;
      }

      // stock < LOW_STOCK_THRESHOLD (0 or 1): atomically claim alert cycle
      const claimed = await prisma.productVariant.updateMany({
        where: {
          id: variant.id,
          lowStockAlertActive: false,
          stock: { lt: LOW_STOCK_THRESHOLD },
        },
        data: {
          lowStockAlertActive: true,
          lowStockAlertTriggeredAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        results.push({
          variantId: variant.id,
          action: 'already_alerted',
          stock: variant.stock,
        });
        continue;
      }

      const targetUrl = `/admin/secure-panel-19x08/dashboard/inventory?search=${encodeURIComponent(variant.sku)}`;
      const notification = await prisma.adminLowStockNotification.create({
        data: {
          variantId: variant.id,
          productId: variant.product.id,
          productName: variant.product.name,
          sku: variant.sku,
          colorName: variant.color?.name || 'Default',
          sizeName: variant.size?.name || 'Free Size',
          stockQuantity: variant.stock,
          threshold: LOW_STOCK_THRESHOLD,
          isRead: false,
          emailStatus: 'PENDING',
          targetUrl,
        },
      });

      const productImage = variant.product?.images?.[0]?.url || null;
      const unreadCount = await getAdminLowStockUnreadCount().catch(() => 1);
      emitAdminLowStockNotification({ ...notification, productImage });
      emitAdminLowStockUnreadCount(unreadCount);

      // Fire email asynchronously without blocking caller/checkout
      sendLowStockAlertEmail(notification.id, { retryOnFailure: true }).catch(() => {});

      results.push({
        variantId: variant.id,
        action: 'triggered',
        stock: variant.stock,
        notificationId: notification.id,
      });
    } catch (err) {
      console.error('[LowStockAlert] Failed evaluating variant:', {
        variantId,
        error: err?.message,
      });
    }
  }

  return results;
}

export async function getAdminLowStockUnreadCount() {
  return prisma.adminLowStockNotification.count({
    where: {
      isRead: false,
      product: { deletedAt: null },
    },
  });
}

async function syncExistingLowStockVariants() {
  const unalerted = await prisma.productVariant.findMany({
    where: {
      stock: { lt: LOW_STOCK_THRESHOLD },
      lowStockAlertActive: false,
      product: { deletedAt: null },
    },
    take: 50,
    include: {
      product: { select: { id: true, name: true, sku: true } },
      color: { select: { name: true } },
      size: { select: { name: true } },
    },
  });

  for (const variant of unalerted) {
    const claimed = await prisma.productVariant.updateMany({
      where: {
        id: variant.id,
        lowStockAlertActive: false,
        stock: { lt: LOW_STOCK_THRESHOLD },
      },
      data: {
        lowStockAlertActive: true,
        lowStockAlertTriggeredAt: new Date(),
      },
    });
    if (claimed.count === 0) continue;

    await prisma.adminLowStockNotification.create({
      data: {
        variantId: variant.id,
        productId: variant.product.id,
        productName: variant.product.name,
        sku: variant.sku,
        colorName: variant.color?.name || 'Default',
        sizeName: variant.size?.name || 'Free Size',
        stockQuantity: variant.stock,
        threshold: LOW_STOCK_THRESHOLD,
        isRead: false,
        emailStatus: 'SKIPPED',
        targetUrl: `/admin/secure-panel-19x08/dashboard/inventory?search=${encodeURIComponent(variant.sku)}`,
      },
    });
  }
}

export async function listAdminLowStockNotifications({ limit = 25, unreadOnly = false } = {}) {
  await syncExistingLowStockVariants().catch(() => {});

  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
  const where = {
    product: { deletedAt: null },
    ...(unreadOnly ? { isRead: false } : {}),
  };

  const [rawItems, unreadCount] = await Promise.all([
    prisma.adminLowStockNotification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
      include: {
        product: {
          select: {
            sku: true,
            images: {
              take: 1,
              orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
              select: { url: true },
            },
          },
        },
      },
    }),
    getAdminLowStockUnreadCount(),
  ]);

  const items = rawItems.map(({ product, ...rest }) => ({
    ...rest,
    productSku: product?.sku || null,
    productImage: product?.images?.[0]?.url || null,
  }));

  return { items, unreadCount };
}

export async function markAdminLowStockNotificationRead(id, adminId = null) {
  const existing = await prisma.adminLowStockNotification.findUnique({
    where: { id },
  });
  if (!existing) return null;

  const updated = existing.isRead
    ? existing
    : await prisma.adminLowStockNotification.update({
        where: { id },
        data: {
          isRead: true,
          readAt: new Date(),
          readByAdminId: adminId ? String(adminId) : null,
        },
      });

  const unreadCount = await getAdminLowStockUnreadCount().catch(() => 0);
  emitAdminLowStockUnreadCount(unreadCount);
  return { notification: updated, unreadCount };
}

export async function markAllAdminLowStockNotificationsRead(adminId = null) {
  const result = await prisma.adminLowStockNotification.updateMany({
    where: { isRead: false },
    data: {
      isRead: true,
      readAt: new Date(),
      readByAdminId: adminId ? String(adminId) : null,
    },
  });

  emitAdminLowStockUnreadCount(0);
  return { updatedCount: result.count, unreadCount: 0 };
}

export async function retryFailedLowStockEmails() {
  const failed = await prisma.adminLowStockNotification.findMany({
    where: {
      emailStatus: 'FAILED',
      emailAttempts: { lt: MAX_EMAIL_ATTEMPTS },
      product: { deletedAt: null },
    },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const results = [];
  for (const item of failed) {
    const res = await sendLowStockAlertEmail(item.id, { retryOnFailure: false });
    results.push({ id: item.id, ...res });
  }
  return results;
}
