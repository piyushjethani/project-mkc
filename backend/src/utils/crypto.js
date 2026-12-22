import crypto from 'crypto';

const getEncryptionKey = () => {
  const secret =
    String(process.env.ENCRYPTION_KEY || process.env.JWT_SECRET || '').trim();
  if (secret.length >= 32) {
    return crypto.createHash('sha256').update(secret).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('ENCRYPTION_KEY or JWT_SECRET must be configured with a strong value (32+ chars) in production.');
  }
  return crypto
    .createHash('sha256')
    .update('dev_only_muskan_encryption_fallback_change_me_2026')
    .digest();
};

/**
 * Encrypt sensitive string at rest using AES-256-GCM
 * Output format: ivHex:authTagHex:cipherHex
 */
export const encryptSecret = (plainText) => {
  if (!plainText) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  let encrypted = cipher.update(String(plainText), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${tag}:${encrypted}`;
};

/**
 * Decrypt AES-256-GCM encrypted secret
 */
export const decryptSecret = (payload) => {
  if (!payload || !payload.includes(':')) return null;
  const [ivHex, tagHex, encryptedHex] = payload.split(':');
  if (!ivHex || !tagHex || !encryptedHex) return null;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
};

/**
 * Mask bank account number (e.g. 123456789012 -> XXXXXXXX9012)
 */
export const maskAccountNumber = (accountNumber) => {
  const clean = String(accountNumber || '').replace(/\s+/g, '');
  if (clean.length <= 4) return clean.replace(/./g, 'X');
  return `${'X'.repeat(clean.length - 4)}${clean.slice(-4)}`;
};

/**
 * Mask UPI ID cleanly (e.g. ananya.sharma@okicici -> an****a@okicici)
 */
export const maskUpiId = (upiId) => {
  const raw = String(upiId || '').trim();
  const [handle, provider] = raw.split('@');
  if (!handle || !provider) return raw;
  if (handle.length <= 2) return `${handle[0]}*@${provider}`;
  return `${handle.slice(0, 2)}${'*'.repeat(Math.min(6, handle.length - 2))}${handle.slice(-1)}@${provider}`;
};

const BANK_PREFIX_MAP = {
  SBIN: 'State Bank of India',
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  AXIS: 'Axis Bank',
  KKBK: 'Kotak Mahindra Bank',
  PUNB: 'Punjab National Bank',
  BARB: 'Bank of Baroda',
  CNRB: 'Canara Bank',
  UBIN: 'Union Bank of India',
  IDIB: 'Indian Bank',
  YESB: 'Yes Bank',
  INDB: 'IndusInd Bank',
  IDFB: 'IDFC First Bank',
  FDRL: 'Federal Bank',
  BKID: 'Bank of India',
  MAHB: 'Bank of Maharashtra',
  IOBA: 'Indian Overseas Bank',
  UCBA: 'UCO Bank',
  CBIN: 'Central Bank of India',
  PSIB: 'Punjab & Sind Bank',
  AIRP: 'Airtel Payments Bank',
  PYTM: 'Paytm Payments Bank',
  KARB: 'Karnataka Bank',
  RATN: 'RBL Bank',
  SCBL: 'Standard Chartered Bank',
  HSBC: 'HSBC India',
  CITI: 'Citibank India',
  DBSS: 'DBS Bank India',
};

export const resolveBankFromIfsc = (ifsc) => {
  const code = String(ifsc || '').trim().toUpperCase();
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(code)) return null;
  const prefix = code.slice(0, 4);
  return BANK_PREFIX_MAP[prefix] || `${prefix} Banking Corporation`;
};
