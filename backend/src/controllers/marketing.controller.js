import prisma from '../config/prisma.js';
import { sendError, sendSuccess } from '../utils/response.js';
import {
  buildPreviewPayload,
  createOrSaveManualCampaign,
  getCustomerManagementList,
  getMarketingAnalytics,
  getMarketingCampaignDetail,
  getMarketingHistoryList,
  getMarketingSettings,
  getSettingAuditLogs,
  processDueMarketingDeliveries,
  resolveAudienceTargets,
  sendTestMarketingNotification,
  updateMarketingSettings,
} from '../services/marketing.service.js';
import { getEmailProviderInfo } from '../services/marketingEmail.service.js';
import { isWhatsappConfigured, normalizeWhatsappPhone } from '../services/whatsapp.service.js';

// =========================================================================
// PUBLIC TRACKING & UNSUBSCRIBE ENDPOINTS (/api/marketing)
// =========================================================================

export const trackEmailClick = async (req, res) => {
  const { recipientId } = req.params;
  const rawTarget = String(req.query.url || '').trim();
  const frontendBase = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

  let safeRedirect = `${frontendBase}/collections`;
  if (rawTarget) {
    if (rawTarget.startsWith('/')) {
      safeRedirect = `${frontendBase}${rawTarget}`;
    } else {
      try {
        const parsed = new URL(rawTarget);
        if (['http:', 'https:'].includes(parsed.protocol)) {
          safeRedirect = rawTarget;
        }
      } catch {}
    }
  }

  try {
    if (recipientId) {
      const rec = await prisma.marketingCampaignRecipient.findUnique({
        where: { id: recipientId },
      });
      if (rec) {
        await prisma.marketingCampaignRecipient.update({
          where: { id: rec.id },
          data: {
            status: 'CLICKED',
            clickedAt: rec.clickedAt || new Date(),
            openedAt: rec.openedAt || new Date(),
          },
        });
        await prisma.notificationDeliveryLog.create({
          data: {
            campaignId: rec.campaignId,
            recipientId: rec.id,
            customerId: rec.customerId,
            channel: rec.channel,
            provider: 'EMAIL_TRACKER',
            eventType: 'CLICKED',
            detail: `Customer clicked campaign link (${safeRedirect})`,
          },
        });
      }
    }
  } catch {
    // Never block user navigation on tracking errors
  }

  return res.redirect(302, safeRedirect);
};

export const getUnsubscribeInfo = async (req, res, next) => {
  try {
    const token = String(req.query.token || '').trim();
    if (!token) {
      return sendError(res, { message: 'Unsubscribe token is required.', statusCode: 400 });
    }
    const customer = await prisma.customer.findUnique({
      where: { unsubscribeToken: token },
      select: {
        id: true,
        name: true,
        email: true,
        emailUnsubscribedAt: true,
        notifyEmailNewProduct: true,
        notifyEmailNewOffer: true,
        notifyEmailPromo: true,
      },
    });
    if (!customer) {
      return sendError(res, { message: 'Invalid or expired unsubscribe link.', statusCode: 404 });
    }
    return sendSuccess(res, {
      message: 'Subscription details loaded.',
      data: {
        name: customer.name,
        email: customer.email,
        unsubscribed: Boolean(customer.emailUnsubscribedAt),
        emailUnsubscribedAt: customer.emailUnsubscribedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const submitUnsubscribe = async (req, res, next) => {
  try {
    const token = String(req.body?.token || req.query?.token || '').trim();
    if (!token) {
      return sendError(res, { message: 'Unsubscribe token is required.', statusCode: 400 });
    }

    const customer = await prisma.customer.findUnique({
      where: { unsubscribeToken: token },
      select: { id: true, email: true },
    });
    if (!customer) {
      return sendError(res, { message: 'Invalid unsubscribe token.', statusCode: 404 });
    }

    const now = new Date();
    await prisma.customer.update({
      where: { id: customer.id },
      data: {
        emailUnsubscribedAt: now,
        notifyEmailNewProduct: false,
        notifyEmailNewOffer: false,
        notifyEmailPromo: false,
        notifyOffers: false,
      },
    });

    return sendSuccess(res, {
      message:
        'You have been unsubscribed from promotional emails. Essential order and invoice emails remain active.',
      data: { email: customer.email, emailUnsubscribedAt: now },
    });
  } catch (error) {
    next(error);
  }
};

// =========================================================================
// ADMIN ENDPOINTS (/api/admin/marketing)
// =========================================================================

export const getAdminMarketingOverview = async (req, res, next) => {
  try {
    const [settings, analytics, recentHistory, customerSummary] = await Promise.all([
      getMarketingSettings(),
      getMarketingAnalytics('monthly'),
      getMarketingHistoryList({ page: 1, limit: 8 }),
      getCustomerManagementList({ page: 1, limit: 1 }),
    ]);

    return sendSuccess(res, {
      message: 'Marketing overview retrieved.',
      data: {
        settings,
        analytics,
        recentCampaigns: recentHistory.campaigns,
        customerSummary: customerSummary.summary,
        providers: {
          email: getEmailProviderInfo(),
          whatsappConfigured: isWhatsappConfigured(),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminMarketingSettings = async (req, res, next) => {
  try {
    const [settings, auditLogs, templates] = await Promise.all([
      getMarketingSettings(),
      getSettingAuditLogs(30),
      prisma.notificationTemplate.findMany({ orderBy: { eventKey: 'asc' } }),
    ]);

    return sendSuccess(res, {
      message: 'Notification settings retrieved.',
      data: {
        settings,
        auditLogs,
        templates,
        providers: {
          email: getEmailProviderInfo(),
          whatsappConfigured: isWhatsappConfigured(),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const putAdminMarketingSettings = async (req, res, next) => {
  try {
    const adminInfo = {
      id: req.admin?.id || req.user?.id || null,
      email: req.admin?.email || req.user?.email || null,
    };
    const updated = await updateMarketingSettings(
      req.body || {},
      adminInfo,
      req.body?.reason || null
    );
    const auditLogs = await getSettingAuditLogs(15);

    return sendSuccess(res, {
      message: updated.masterAutoEnabled
        ? 'Notification settings saved (Automatic notifications active).'
        : 'All automatic promotional notifications are now paused.',
      data: { settings: updated, auditLogs },
    });
  } catch (error) {
    next(error);
  }
};

export const putAdminNotificationTemplate = async (req, res, next) => {
  try {
    const { eventKey } = req.params;
    const { templateName, languageCode, bodyPreview, isApproved, isActive } = req.body || {};

    const updated = await prisma.notificationTemplate.update({
      where: { eventKey },
      data: {
        ...(templateName !== undefined ? { templateName: String(templateName).trim() } : {}),
        ...(languageCode !== undefined ? { languageCode: String(languageCode).trim() || 'en_US' } : {}),
        ...(bodyPreview !== undefined ? { bodyPreview: String(bodyPreview) } : {}),
        ...(typeof isApproved === 'boolean' ? { isApproved } : {}),
        ...(typeof isActive === 'boolean' ? { isActive } : {}),
      },
    });

    return sendSuccess(res, {
      message: 'Template settings updated.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminMarketingCustomers = async (req, res, next) => {
  try {
    const { search = '', filter = 'all', page = 1, limit = 25 } = req.query;
    const result = await getCustomerManagementList({ search, filter, page, limit });
    return sendSuccess(res, {
      message: 'Customer notification preferences loaded.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const patchAdminCustomerConsent = async (req, res, next) => {
  try {
    const { customerId } = req.params;
    const body = req.body || {};
    const data = {};

    const booleanFields = [
      'notifyEmailNewProduct',
      'notifyEmailNewOffer',
      'notifyEmailPromo',
      'notifyWhatsappNewProduct',
      'notifyWhatsappNewOffer',
      'notifyWhatsappPromo',
    ];
    for (const key of booleanFields) {
      if (typeof body[key] === 'boolean') data[key] = body[key];
    }

    if (body.whatsappNumber !== undefined) {
      const cleanWa = body.whatsappNumber ? normalizeWhatsappPhone(body.whatsappNumber) : null;
      if (body.whatsappNumber && !cleanWa) {
        return sendError(res, {
          message: 'Please provide a valid 10-digit or E.164 WhatsApp number.',
          statusCode: 400,
        });
      }
      data.whatsappNumber = body.whatsappNumber ? String(body.whatsappNumber).trim() : null;
    }

    if (data.notifyEmailNewProduct || data.notifyEmailNewOffer || data.notifyEmailPromo) {
      data.emailUnsubscribedAt = null;
    }
    if (data.notifyWhatsappNewProduct || data.notifyWhatsappNewOffer || data.notifyWhatsappPromo) {
      data.whatsappOptOutAt = null;
    }
    if (body.emailUnsubscribed === true) {
      data.emailUnsubscribedAt = new Date();
      data.notifyEmailNewProduct = false;
      data.notifyEmailNewOffer = false;
      data.notifyEmailPromo = false;
    }
    if (body.whatsappOptOut === true) {
      data.whatsappOptOutAt = new Date();
      data.notifyWhatsappNewProduct = false;
      data.notifyWhatsappNewOffer = false;
      data.notifyWhatsappPromo = false;
    }

    const updated = await prisma.customer.update({
      where: { id: customerId },
      data,
    });

    return sendSuccess(res, {
      message: 'Customer notification preferences updated.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const postBulkAdminCustomerConsent = async (req, res, next) => {
  try {
    const { channel = 'BOTH', enabled = true, customerIds = [] } = req.body || {};
    const cleanChannel = String(channel || 'BOTH').toUpperCase();
    const flag = Boolean(enabled);
    const hasIds = Array.isArray(customerIds) && customerIds.length > 0;

    let emailUpdated = 0;
    let whatsappUpdated = 0;

    if (cleanChannel === 'EMAIL' || cleanChannel === 'BOTH') {
      const emailWhere = {
        email: { not: null },
        emailUnsubscribedAt: null,
        ...(hasIds ? { id: { in: customerIds } } : {}),
      };
      const resEmail = await prisma.customer.updateMany({
        where: emailWhere,
        data: {
          notifyOffers: flag,
          notifyEmailNewProduct: flag,
          notifyEmailNewOffer: flag,
          notifyEmailPromo: flag,
        },
      });
      emailUpdated = resEmail.count;
    }

    if (cleanChannel === 'WHATSAPP' || cleanChannel === 'BOTH') {
      const waWhere = {
        whatsappOptOutAt: null,
        OR: [{ whatsappNumber: { not: null } }, { phone: { not: null } }],
        ...(hasIds ? { id: { in: customerIds } } : {}),
      };
      const resWa = await prisma.customer.updateMany({
        where: waWhere,
        data: {
          notifyWhatsappNewProduct: flag,
          notifyWhatsappNewOffer: flag,
          notifyWhatsappPromo: flag,
        },
      });
      whatsappUpdated = resWa.count;
    }

    return sendSuccess(res, {
      message: `Updated consent for ${Math.max(emailUpdated, whatsappUpdated)} active customer(s).`,
      data: { emailUpdated, whatsappUpdated },
    });
  } catch (error) {
    next(error);
  }
};

export const postPreviewCampaignAudience = async (req, res, next) => {
  try {
    const result = await resolveAudienceTargets(req.body || {});
    return sendSuccess(res, {
      message: 'Audience eligibility calculated.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const postPreviewCampaignMessage = async (req, res, next) => {
  try {
    const preview = buildPreviewPayload(req.body || {});
    return sendSuccess(res, {
      message: 'Campaign preview generated.',
      data: preview,
    });
  } catch (error) {
    next(error);
  }
};

export const postTestCampaignMessage = async (req, res, next) => {
  try {
    const result = await sendTestMarketingNotification(req.body || {});
    return sendSuccess(res, {
      message: 'Test message sent successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const postAdminMarketingCampaign = async (req, res, next) => {
  try {
    const adminId = req.admin?.id ? String(req.admin.id) : null;
    const result = await createOrSaveManualCampaign(req.body || {}, adminId);
    return sendSuccess(res, {
      message:
        result.campaign.status === 'DRAFT'
          ? 'Campaign draft saved.'
          : result.campaign.status === 'SCHEDULED'
          ? 'Campaign scheduled successfully.'
          : 'Campaign dispatched to eligible customers.',
      statusCode: 201,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminMarketingCampaigns = async (req, res, next) => {
  try {
    const {
      page = 1,
      limit = 15,
      channel = 'all',
      status = 'all',
      triggerSource = 'all',
      period = 'all',
      search = '',
    } = req.query;

    const result = await getMarketingHistoryList({
      page,
      limit,
      channel,
      status,
      triggerSource,
      period,
      search,
    });

    return sendSuccess(res, {
      message: 'Campaign history retrieved.',
      data: result.campaigns,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
};

export const getAdminMarketingCampaignById = async (req, res, next) => {
  try {
    const detail = await getMarketingCampaignDetail(req.params.id);
    return sendSuccess(res, {
      message: 'Campaign details retrieved.',
      data: detail,
    });
  } catch (error) {
    next(error);
  }
};

export const postRetryFailedCampaign = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updated = await prisma.marketingCampaignRecipient.updateMany({
      where: { campaignId: id, status: 'FAILED' },
      data: { status: 'PENDING', attempts: 0, nextRetryAt: new Date(), errorMessage: null },
    });
    if (updated.count > 0) {
      await prisma.marketingCampaign.update({
        where: { id },
        data: { status: 'QUEUED', pendingCount: updated.count },
      });
      await processDueMarketingDeliveries().catch(() => {});
    }
    return sendSuccess(res, {
      message: `Re-queued ${updated.count} failed recipient(s).`,
      data: { requeuedCount: updated.count },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdminMarketingCampaign = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await prisma.marketingCampaign.findUnique({ where: { id } });
    if (!existing) {
      return sendError(res, { message: 'Campaign not found.', statusCode: 404 });
    }
    await prisma.marketingCampaign.delete({ where: { id } });
    return sendSuccess(res, { message: 'Campaign deleted.', data: null });
  } catch (error) {
    next(error);
  }
};

export const getAdminMarketingAnalyticsReport = async (req, res, next) => {
  try {
    const { period = 'monthly' } = req.query;
    const analytics = await getMarketingAnalytics(String(period || 'monthly').toLowerCase());
    return sendSuccess(res, {
      message: 'Marketing analytics retrieved.',
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
};
