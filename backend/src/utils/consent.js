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
