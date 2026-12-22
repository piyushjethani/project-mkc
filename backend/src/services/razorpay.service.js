import Razorpay from 'razorpay';
import crypto from 'crypto';

export const getRazorpayKeyId = () => {
  const key = (process.env.RAZORPAY_KEY_ID || '').trim();
  if (key) return key;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('RAZORPAY_KEY_ID is not configured.');
  }
  return 'rzp_test_local_placeholder';
};

export const getRazorpaySecret = () => {
  const secret = (process.env.RAZORPAY_SECRET || process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('RAZORPAY_SECRET is not configured.');
  }
  return 'local_dev_placeholder_razorpay_secret_2026';
};

let rzpInstance = null;

export const getRazorpayInstance = () => {
  if (!rzpInstance) {
    const key_id = getRazorpayKeyId();
    const key_secret = getRazorpaySecret();

    rzpInstance = new Razorpay({
      key_id,
      key_secret,
    });
  }
  return rzpInstance;
};

/**
 * Create a new Razorpay Order
 * @param {Object} params
 * @param {number} params.amount - Amount in INR (will be converted to paise)
 * @param {string} params.receipt - Internal order or receipt number
 * @param {Object} [params.notes] - Key-value notes for the transaction
 * @returns {Promise<Object>} Razorpay order object
 */
export const createRazorpayOrder = async ({ amount, receipt, notes = {} }) => {
  const rzp = getRazorpayInstance();
  const amountInPaise = Math.round(Number(amount) * 100);

  const options = {
    amount: amountInPaise,
    currency: 'INR',
    receipt: String(receipt || `rcpt_${Date.now()}`),
    notes: {
      boutique: 'MUSKAN COLLECTION',
      ...notes,
    },
  };

  return await rzp.orders.create(options);
};

/**
 * Verify Razorpay payment signature
 * @param {Object} params
 * @param {string} params.razorpayOrderId
 * @param {string} params.razorpayPaymentId
 * @param {string} params.razorpaySignature
 * @returns {boolean}
 */
export const verifyRazorpaySignature = ({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) => {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }

  const secret = getRazorpaySecret();
  const text = `${razorpayOrderId}|${razorpayPaymentId}`;

  const generatedSignature = crypto
    .createHmac('sha256', secret)
    .update(text)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(generatedSignature, 'utf-8'),
      Buffer.from(razorpaySignature, 'utf-8')
    );
  } catch {
    return generatedSignature === razorpaySignature;
  }
};

/**
 * Verify Razorpay Webhook X-Razorpay-Signature against exact raw request body
 * @param {Object} params
 * @param {Buffer|string} params.rawBody
 * @param {string} params.signature
 * @returns {boolean}
 */
export const verifyRazorpayWebhookSignature = ({ rawBody, signature }) => {
  if (!rawBody || !signature) {
    return false;
  }

  const configured = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!configured) {
    if (process.env.NODE_ENV === 'production') return false;
    // Dev fallback only.
  }
  const webhookSecret = configured || getRazorpaySecret();

  const expectedSignature = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  try {
    const a = Buffer.from(expectedSignature, 'utf-8');
    const b = Buffer.from(String(signature).trim(), 'utf-8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
};
