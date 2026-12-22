import crypto from 'crypto';

const GRAPH_VERSION = process.env.WHATSAPP_API_VERSION?.trim() || 'v20.0';

export function getWhatsappConfig() {
  return {
    accessToken: (process.env.WHATSAPP_ACCESS_TOKEN || '').trim(),
    phoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim(),
    businessAccountId: (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim(),
    webhookVerifyToken: (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim(),
    appSecret: (process.env.WHATSAPP_APP_SECRET || '').trim(),
    defaultCountryCode: (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || '91').trim(),
  };
}

export function isWhatsappConfigured() {
  const { accessToken, phoneNumberId } = getWhatsappConfig();
  return Boolean(accessToken && phoneNumberId);
}

/**
 * Normalize Indian / international mobile number to digits-only E.164 (without leading '+').
 * Returns null when invalid.
 */
export function normalizeWhatsappPhone(rawPhone, defaultCountryCode = '91') {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return `${defaultCountryCode}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return `${defaultCountryCode}${digits.slice(1)}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return null;
}

/**
 * Verify X-Hub-Signature-256 on incoming Meta WhatsApp webhook events.
 */
export function verifyWhatsappWebhookSignature({ rawBody, signatureHeader }) {
  const { appSecret } = getWhatsappConfig();
  if (!appSecret) {
    // Fail closed in production; allow explicit local opt-in only.
    return process.env.NODE_ENV !== 'production' && process.env.ALLOW_INSECURE_WEBHOOKS === 'true';
  }
  if (!signatureHeader || !rawBody) return false;
  const sig = String(signatureHeader).replace(/^sha256=/i, '').trim();
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  if (sig.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'));
}

/**
 * Build Meta WhatsApp Cloud API request payload (approved template preferred, clean media & CTA params).
 */
export function buildWhatsappCloudPayload({
  to,
  templateName,
  languageCode = 'en_US',
  imageUrl = null,
  bodyParams = [],
  buttonUrlSuffix = null,
  fallbackText = '',
  allowFreeformText = false,
}) {
  const cleanTo = normalizeWhatsappPhone(to);
  if (!cleanTo) {
    const err = new Error('Invalid recipient WhatsApp number.');
    err.statusCode = 400;
    throw err;
  }

  if (templateName) {
    const components = [];
    if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
      components.push({
        type: 'header',
        parameters: [
          {
            type: 'image',
            image: { link: imageUrl },
          },
        ],
      });
    }
    const cleanParams = (Array.isArray(bodyParams) ? bodyParams : [])
      .map((val) => String(val ?? '').trim())
      .filter(Boolean)
      .slice(0, 6);

    if (cleanParams.length > 0) {
      components.push({
        type: 'body',
        parameters: cleanParams.map((text) => ({
          type: 'text',
          text: text.slice(0, 512),
        })),
      });
    }

    if (buttonUrlSuffix) {
      components.push({
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [
          {
            type: 'text',
            text: String(buttonUrlSuffix).replace(/^\/+/, '').slice(0, 250),
          },
        ],
      });
    }

    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode || 'en_US' },
        ...(components.length > 0 ? { components } : {}),
      },
    };
  }

  if (allowFreeformText && fallbackText) {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: cleanTo,
      type: 'text',
      text: {
        preview_url: true,
        body: String(fallbackText).slice(0, 1024),
      },
    };
  }

  const err = new Error(
    'No approved WhatsApp template configured for this marketing event. Configure and approve a Meta template in Notification Settings or Templates.'
  );
  err.statusCode = 400;
  throw err;
}

/**
 * Dispatch a message via Official Meta WhatsApp Business Cloud API.
 */
export async function sendWhatsappCloudMessage({
  to,
  templateName,
  languageCode = 'en_US',
  imageUrl = null,
  bodyParams = [],
  buttonUrlSuffix = null,
  fallbackText = '',
  allowFreeformText = false,
}) {
  const { accessToken, phoneNumberId } = getWhatsappConfig();
  if (!accessToken || !phoneNumberId) {
    const err = new Error(
      'WhatsApp Business Cloud API is not configured. Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in backend/.env.'
    );
    err.statusCode = 503;
    throw err;
  }

  const payload = buildWhatsappCloudPayload({
    to,
    templateName,
    languageCode,
    imageUrl,
    bodyParams,
    buttonUrlSuffix,
    fallbackText,
    allowFreeformText,
  });

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      data?.error?.message || `WhatsApp Cloud API failed with HTTP ${response.status}`;
    const err = new Error(errMsg);
    err.statusCode = response.status;
    err.providerPayload = data;
    throw err;
  }

  const messageId = data?.messages?.[0]?.id || null;
  return {
    provider: 'WHATSAPP_CLOUD',
    messageId,
    statusCode: response.status,
    rawResponse: data,
    payload,
  };
}

/**
 * Parse delivery statuses (sent, delivered, read, failed) and inbound STOP/OPTOUT messages.
 */
export function parseWhatsappWebhookEvents(body = {}) {
  const statusUpdates = [];
  const optOutNumbers = [];

  const entries = Array.isArray(body?.entry) ? body.entry : [];
  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      const val = change?.value || {};
      const statuses = Array.isArray(val.statuses) ? val.statuses : [];
      for (const st of statuses) {
        if (!st?.id || !st?.status) continue;
        statusUpdates.push({
          providerMessageId: String(st.id),
          status: String(st.status).toLowerCase(), // sent | delivered | read | failed
          timestamp: st.timestamp ? new Date(Number(st.timestamp) * 1000) : new Date(),
          recipientId: st.recipient_id ? String(st.recipient_id) : null,
          errorMessage: Array.isArray(st.errors) && st.errors[0]?.message
            ? String(st.errors[0].message)
            : null,
          raw: st,
        });
      }

      const messages = Array.isArray(val.messages) ? val.messages : [];
      for (const msg of messages) {
        const textBody = String(msg?.text?.body || msg?.button?.text || '')
          .trim()
          .toUpperCase();
        if (
          textBody === 'STOP' ||
          textBody === 'UNSUBSCRIBE' ||
          textBody === 'OPTOUT' ||
          textBody === 'OPT OUT' ||
          textBody === 'STOP PROMOTIONS'
        ) {
          if (msg.from) optOutNumbers.push(String(msg.from));
        }
      }
    }
  }

  return { statusUpdates, optOutNumbers: [...new Set(optOutNumbers)] };
}
