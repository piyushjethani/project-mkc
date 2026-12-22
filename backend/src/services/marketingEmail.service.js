import nodemailer from 'nodemailer';

let smtpTransporter = null;

function getSmtpTransporter() {
  if (!smtpTransporter && process.env.EMAIL_USER && process.env.EMAIL_PASSWORD) {
    smtpTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT, 10) || 587,
      secure: parseInt(process.env.EMAIL_PORT, 10) === 465,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });
  }
  return smtpTransporter;
}

export function getEmailProviderInfo() {
  const hasResend = Boolean((process.env.RESEND_API_KEY || '').trim());
  const hasSmtp = Boolean(
    (process.env.EMAIL_USER || '').trim() && (process.env.EMAIL_PASSWORD || '').trim()
  );
  const rawResendFrom = (process.env.RESEND_FROM_EMAIL || '').trim();
  const isConsumerWebmail = /@(gmail|googlemail|yahoo|outlook|hotmail|live|icloud)\.com>?$/i.test(
    rawResendFrom
  );
  const resendFrom =
    rawResendFrom && !isConsumerWebmail ? rawResendFrom : 'onboarding@resend.dev';

  return {
    provider: hasResend ? 'RESEND' : hasSmtp ? 'SMTP' : 'NONE',
    configured: hasResend || hasSmtp,
    hasSmtpFallback: hasSmtp,
    fromAddress: hasResend
      ? resendFrom
      : process.env.EMAIL_USER?.trim() || 'no-reply@muskancollection.com',
  };
}

function escapeHtml(value = '') {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Build responsive luxury off-white / black / gold / terracotta HTML template for Muskan Collection campaigns.
 */
export function buildMarketingEmailHtml({
  campaignName = 'Muskan Collection Update',
  title = 'New Arrival at Muskan Collection',
  message = '',
  imageUrl = null,
  notificationType = 'CUSTOM_ANNOUNCEMENT',
  ctaLabel = 'Shop Now',
  targetUrl = 'http://localhost:3000/collections',
  unsubscribeUrl = 'http://localhost:3000/unsubscribe',
  metadata = {},
} = {}) {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  const regularPrice = metadata?.regularPrice ? Number(metadata.regularPrice) : null;
  const discountedPrice = metadata?.discountedPrice ? Number(metadata.discountedPrice) : null;
  const discountLabel = metadata?.discountLabel ? String(metadata.discountLabel) : null;
  const couponCode = metadata?.couponCode ? String(metadata.couponCode) : null;
  const validityText = metadata?.validityText ? String(metadata.validityText) : null;

  const badgeLabel =
    notificationType === 'NEW_PRODUCT'
      ? 'NEW ARRIVAL'
      : notificationType === 'SPECIAL_OFFER'
      ? 'EXCLUSIVE OFFER'
      : notificationType === 'SEASONAL_SALE'
      ? 'SALE ANNOUNCEMENT'
      : notificationType === 'NEW_COLLECTION'
      ? 'NEW COLLECTION'
      : notificationType === 'FESTIVAL_GREETINGS'
      ? 'FESTIVE CURATION'
      : 'BOUTIQUE ANNOUNCEMENT';

  const hasDiscountedPrice =
    discountedPrice !== null &&
    regularPrice !== null &&
    Number.isFinite(discountedPrice) &&
    Number.isFinite(regularPrice) &&
    discountedPrice < regularPrice;

  const priceHtml =
    regularPrice && Number.isFinite(regularPrice)
      ? `<div style="margin: 16px 0; padding: 14px 18px; background-color: #FAF7F2; border: 1px solid #E9E2D5; border-radius: 10px;">
          ${
            hasDiscountedPrice
              ? `<span style="font-size: 14px; color: #77736B; text-decoration: line-through; margin-right: 10px;">₹${regularPrice.toLocaleString('en-IN')}</span>
                 <span style="font-size: 20px; font-weight: 700; color: #B5533C;">₹${discountedPrice.toLocaleString('en-IN')}</span>`
              : `<span style="font-size: 20px; font-weight: 700; color: #1F1619;">₹${regularPrice.toLocaleString('en-IN')}</span>`
          }
          ${
            discountLabel
              ? `<span style="display: inline-block; margin-left: 10px; padding: 3px 10px; background: #B5533C; color: #FFFFFF; border-radius: 99px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em;">${escapeHtml(discountLabel)}</span>`
              : ''
          }
        </div>`
      : discountLabel || couponCode
      ? `<div style="margin: 16px 0; padding: 14px 18px; background-color: #FAF7F2; border: 1px solid #C6A04A; border-radius: 10px; text-align: center;">
          ${discountLabel ? `<p style="margin: 0; font-size: 16px; font-weight: 700; color: #B5533C;">${escapeHtml(discountLabel)}</p>` : ''}
          ${couponCode ? `<p style="margin: 6px 0 0; font-size: 13px; color: #1F1619;">Use Code: <strong style="padding: 3px 8px; background: #FFFFFF; border: 1px dashed #C6A04A; border-radius: 6px; letter-spacing: 1px;">${escapeHtml(couponCode)}</strong></p>` : ''}
        </div>`
      : '';

  return `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${escapeHtml(title)}</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #F7F5EF; font-family: Georgia, 'Times New Roman', serif; color: #1F1619;">
        <div style="background-color: #F7F5EF; padding: 28px 12px;">
          <div style="max-width: 620px; margin: 0 auto; background-color: #FFFFFF; border: 1px solid #E9E2D5; border-radius: 14px; overflow: hidden;">
            <!-- Header -->
            <div style="padding: 24px 28px 18px; text-align: center; border-bottom: 2px solid #C6A04A; background-color: #FAF7F2;">
              <p style="margin: 0; font-size: 10px; font-family: Arial, sans-serif; letter-spacing: 0.24em; color: #B5533C; font-weight: 700; text-transform: uppercase;">
                ${badgeLabel}
              </p>
              <h1 style="margin: 8px 0 2px; font-size: 24px; letter-spacing: 0.14em; color: #1F1619; text-transform: uppercase;">
                MUSKAN COLLECTION
              </h1>
              <p style="margin: 0; font-size: 12px; color: #77736B; font-style: italic;">
                Luxury Indian Ethnic &amp; Bridal Boutique · Since 2002
              </p>
            </div>

            <!-- Hero Image -->
            ${
              imageUrl
                ? `<div style="background-color: #FAF7F2; text-align: center;">
                    <a href="${escapeHtml(targetUrl)}" style="display: block; text-decoration: none;">
                      <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)}" style="width: 100%; max-height: 420px; object-fit: cover; display: block;" />
                    </a>
                  </div>`
                : ''
            }

            <!-- Content Body -->
            <div style="padding: 26px 28px;">
              <h2 style="margin: 0 0 12px; font-size: 22px; line-height: 1.3; color: #1F1619;">
                ${escapeHtml(title)}
              </h2>
              <p style="margin: 0 0 16px; font-family: Arial, sans-serif; font-size: 14px; line-height: 1.65; color: #3A3532; white-space: pre-line;">
                ${escapeHtml(message)}
              </p>

              ${priceHtml}

              ${
                validityText
                  ? `<p style="margin: 0 0 16px; font-family: Arial, sans-serif; font-size: 12px; color: #77736B;">
                      Validity: <strong style="color: #1F1619;">${escapeHtml(validityText)}</strong>
                    </p>`
                  : ''
              }

              <div style="text-align: center; margin: 24px 0 12px;">
                <a href="${escapeHtml(targetUrl)}" style="display: inline-block; padding: 13px 28px; background-color: #B5533C; color: #FFFFFF; font-family: Arial, sans-serif; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; text-decoration: none; border-radius: 8px; border: 1px solid #C6A04A;">
                  ${escapeHtml(ctaLabel || 'Shop Now')}
                </a>
              </div>
            </div>

            <!-- Footer -->
            <div style="padding: 18px 28px; background-color: #FAF7F2; border-top: 1px solid #E9E2D5; text-align: center; font-family: Arial, sans-serif; font-size: 11px; color: #77736B; line-height: 1.6;">
              <p style="margin: 0; font-weight: 600; color: #1F1619;">MY MUSKAN COLLECTION</p>
              <p style="margin: 4px 0;">2nd Floor, Azad Chowk, Bhilwara, Rajasthan – 311001 · <a href="${escapeHtml(frontendUrl)}" style="color: #B5533C; text-decoration: none;">Visit Website</a></p>
              <p style="margin: 10px 0 0;">
                You received this email because you subscribed to Muskan Collection updates (${escapeHtml(campaignName)}).<br/>
                <a href="${escapeHtml(unsubscribeUrl)}" style="color: #77736B; text-decoration: underline;">Unsubscribe from promotional emails</a>
              </p>
            </div>
          </div>
        </div>
      </body>
    </html>
  `;
}

/**
 * Send promotional email via Resend (when RESEND_API_KEY present) or configured Nodemailer SMTP.
 */
export async function sendMarketingEmail({ to, subject, html, text = '' }) {
  const { provider, configured, hasSmtpFallback, fromAddress } = getEmailProviderInfo();
  if (!configured) {
    const err = new Error(
      'Email provider is not configured. Set RESEND_API_KEY or EMAIL_USER/EMAIL_PASSWORD in backend/.env.'
    );
    err.statusCode = 503;
    throw err;
  }

  if (provider === 'RESEND') {
    const apiKey = process.env.RESEND_API_KEY.trim();
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress.includes('<') ? fromAddress : `Muskan Collection <${fromAddress}>`,
        to: [to],
        subject,
        html,
        ...(text ? { text } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // In Resend developer/testing mode (403/422 domain or recipient restriction), fall back cleanly to SMTP if configured
      if ((res.status === 403 || res.status === 422) && hasSmtpFallback) {
        console.warn('[MarketingEmail] Resend 403 restriction; falling back to SMTP.', {
          to,
          reason: data?.message,
        });
        const mailer = getSmtpTransporter();
        const info = await mailer.sendMail({
          from: `"Muskan Collection" <${process.env.EMAIL_USER}>`,
          to,
          subject,
          html,
          ...(text ? { text } : {}),
        });
        return {
          provider: 'SMTP',
          messageId: info?.messageId || null,
          statusCode: 250,
          rawResponse: {
            accepted: info?.accepted || [],
            response: info?.response || '',
            fallbackFrom: 'RESEND',
            resendReason: data?.message || null,
          },
        };
      }
      const err = new Error(data?.message || `Resend API failed (${res.status})`);
      err.statusCode = res.status;
      throw err;
    }

    return {
      provider: 'RESEND',
      messageId: data?.id || null,
      statusCode: res.status,
      rawResponse: data,
    };
  }

  const mailer = getSmtpTransporter();
  const info = await mailer.sendMail({
    from: `"Muskan Collection" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
    ...(text ? { text } : {}),
  });

  return {
    provider: 'SMTP',
    messageId: info?.messageId || null,
    statusCode: 250,
    rawResponse: { accepted: info?.accepted || [], response: info?.response || '' },
  };
}
