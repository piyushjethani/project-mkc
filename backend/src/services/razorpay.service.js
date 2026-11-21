import Razorpay from 'razorpay';
import crypto from 'crypto';

const getRazorpayKeyId = () => process.env.RAZORPAY_KEY_ID || 'rzp_test_SdJwqPowTwbC86';
const getRazorpaySecret = () => process.env.RAZORPAY_SECRET || 'U33635n0Cl4yeqONaAXMyEQc';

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
