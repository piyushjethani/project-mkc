import prisma from '../config/prisma.js';

/**
 * Default backend-only notification preferences for newly created customer accounts.
 * Email & WhatsApp/SMS transactional preferences default to ON.
 * Marketing consent flags remain strictly OFF until explicit customer opt-in in Account Settings.
 */
export function getDefaultNotificationPreferences({ phone = null } = {}) {
  const cleanWa = phone ? String(phone).replace(/\D/g, '').slice(-10) : null;
  return {
    notifyEmailOrders: true,
    notifySmsOrders: true,
    ...(cleanWa && /^[6-9]\d{9}$/.test(cleanWa) ? { whatsappNumber: cleanWa } : {}),
    notifyOffers: false,
    notifyEmailNewProduct: false,
    notifyEmailNewOffer: false,
    notifyEmailPromo: false,
    notifyWhatsappNewProduct: false,
    notifyWhatsappNewOffer: false,
    notifyWhatsappPromo: false,
  };
}

/**
 * Safely backfill missing default notification preferences for legacy customer rows
 * without ever overwriting existing true/false preferences.
 */
export async function ensureDefaultNotificationPreferences(
  customer,
  { phone = null, tx = prisma } = {}
) {
  if (!customer?.id) return customer;
  const patch = {};
  if (customer.notifyEmailOrders === null || customer.notifyEmailOrders === undefined) {
    patch.notifyEmailOrders = true;
  }
  if (customer.notifySmsOrders === null || customer.notifySmsOrders === undefined) {
    patch.notifySmsOrders = true;
  }
  const cleanWa = phone ? String(phone).replace(/\D/g, '').slice(-10) : null;
  if (!customer.whatsappNumber && cleanWa && /^[6-9]\d{9}$/.test(cleanWa)) {
    patch.whatsappNumber = cleanWa;
  }
  if (Object.keys(patch).length === 0) {
    return customer;
  }
  return tx.customer.update({
    where: { id: customer.id },
    data: patch,
  });
}

/**
 * Build explicit, non-silent marketing consent update payload for Customer rows.
 * Never enables consent unless explicitly opted in.
 */
export function buildRegistrationConsentData({
  emailMarketingConsent = false,
  whatsappMarketingConsent = false,
  whatsappNumber = null,
  hasEmail = false,
  source = 'REGISTRATION',
} = {}) {
  const now = new Date();
  const emailOptIn = Boolean(emailMarketingConsent) && Boolean(hasEmail);
  const waOptIn = Boolean(whatsappMarketingConsent) && Boolean(whatsappNumber);

  const data = {};
  if (emailOptIn) {
    data.notifyOffers = true;
    data.notifyEmailNewProduct = true;
    data.notifyEmailNewOffer = true;
    data.notifyEmailPromo = true;
    data.emailUnsubscribedAt = null;
    data.emailConsentAt = now;
  }
  if (waOptIn) {
    data.whatsappNumber = whatsappNumber;
    data.notifyWhatsappNewProduct = true;
    data.notifyWhatsappNewOffer = true;
    data.notifyWhatsappPromo = true;
    data.whatsappOptOutAt = null;
    data.whatsappConsentAt = now;
  }
  if (emailOptIn || waOptIn) {
    data.consentSource = source;
  }
  return data;
}
