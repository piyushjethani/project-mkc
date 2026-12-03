import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { generateToken, getCookieOptions } from '../utils/token.js';
import { sendSuccess, sendError } from '../utils/response.js';
import { uploadMediaDirect } from './media.controller.js';

const SAFE_CUSTOMER_SELECT = {
  id: true,
  name: true,
  phone: true,
  email: true,
  gender: true,
  profilePhoto: true,
  notifyEmailOrders: true,
  notifySmsOrders: true,
  notifyOffers: true,
  address: true,
  city: true,
  state: true,
  pincode: true,
  lastLoginAt: true,
};

const VALID_GENDERS = new Set(['Female', 'Male', 'Non-binary', 'Prefer not to say', '']);

/**
 * POST /api/customer-auth/register
 * Create or claim a customer account and issue customer_token cookie
 */
export const registerCustomer = async (req, res, next) => {
  try {
    const { name, phone, email, password } = req.body;

    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').replace(/\D/g, '').slice(-10);
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;

    if (cleanName.length < 2) {
      return sendError(res, {
        message: 'Please enter your full name (minimum 2 characters).',
        statusCode: 400,
      });
    }

    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return sendError(res, {
        message: 'Please provide a valid 10-digit Indian mobile number.',
        statusCode: 400,
      });
    }

    if (!password || String(password).length < 6) {
      return sendError(res, {
        message: 'Password must be at least 6 characters long.',
        statusCode: 400,
      });
    }

    const existingByPhone = await prisma.customer.findUnique({
      where: { phone: cleanPhone },
    });

    if (existingByPhone && existingByPhone.passwordHash) {
      return sendError(res, {
        message: 'An account with this mobile number already exists. Please sign in.',
        statusCode: 409,
      });
    }

    if (cleanEmail) {
      const existingByEmail = await prisma.customer.findFirst({
        where: {
          email: cleanEmail,
          passwordHash: { not: null },
        },
      });
      if (existingByEmail && existingByEmail.id !== existingByPhone?.id) {
        return sendError(res, {
          message: 'An account with this email already exists. Please sign in.',
          statusCode: 409,
        });
      }
    }

    const passwordHash = await bcrypt.hash(String(password), 12);

    const customer = existingByPhone
      ? await prisma.customer.update({
          where: { id: existingByPhone.id },
          data: {
            name: cleanName,
            email: cleanEmail || existingByPhone.email,
            passwordHash,
            lastLoginAt: new Date(),
          },
          select: SAFE_CUSTOMER_SELECT,
        })
      : await prisma.customer.create({
          data: {
            name: cleanName,
            phone: cleanPhone,
            email: cleanEmail,
            passwordHash,
            lastLoginAt: new Date(),
          },
          select: SAFE_CUSTOMER_SELECT,
        });

    const token = generateToken({
      id: customer.id,
      phone: customer.phone,
      type: 'CUSTOMER',
    });

    res.cookie('customer_token', token, getCookieOptions());

    return sendSuccess(res, {
      message: 'Account created and signed in successfully.',
      statusCode: 201,
      data: {
        customer,
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/customer-auth/login
 * Authenticate customer using phone or email + password
 */
export const loginCustomer = async (req, res, next) => {
  try {
    const { identifier, email, phone, password } = req.body;
    const rawIdentifier = String(identifier || phone || email || '').trim();

    if (!rawIdentifier || !password) {
      return sendError(res, {
        message: 'Mobile number/email and password are required.',
        statusCode: 400,
      });
    }

    const digitsOnly = rawIdentifier.replace(/\D/g, '').slice(-10);
    const isEmail = rawIdentifier.includes('@');

    const customer = await prisma.customer.findFirst({
      where: isEmail
        ? { email: rawIdentifier.toLowerCase(), passwordHash: { not: null } }
        : { phone: digitsOnly || rawIdentifier, passwordHash: { not: null } },
    });

    if (!customer || !customer.passwordHash) {
      return sendError(res, {
        message: 'Invalid mobile/email or password.',
        statusCode: 401,
      });
    }

    const isMatch = await bcrypt.compare(String(password), customer.passwordHash);
    if (!isMatch) {
      return sendError(res, {
        message: 'Invalid mobile/email or password.',
        statusCode: 401,
      });
    }

    const updated = await prisma.customer.update({
      where: { id: customer.id },
      data: { lastLoginAt: new Date() },
      select: SAFE_CUSTOMER_SELECT,
    });

    const token = generateToken({
      id: updated.id,
      phone: updated.phone,
      type: 'CUSTOMER',
    });

    res.cookie('customer_token', token, getCookieOptions());

    return sendSuccess(res, {
      message: 'Signed in successfully.',
      data: {
        customer: updated,
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/customer-auth/logout
 * Clear customer_token cookie
 */
export const logoutCustomer = async (req, res) => {
  res.clearCookie('customer_token', {
    ...getCookieOptions(),
    maxAge: 0,
  });

  return sendSuccess(res, {
    message: 'Signed out successfully.',
    data: null,
  });
};

/**
 * GET /api/customer-auth/me
 * Return authenticated customer profile and recent orders
 */
export const getCustomerMe = async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: {
        OR: [{ customerId: req.customer.id }, { customerPhone: req.customer.phone }],
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        items: true,
        cancellation: true,
        statusHistory: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Customer session verified.',
      data: {
        customer: req.customer,
        orders: orders.map((o) => ({
          ...o,
          subtotal: Number(o.subtotal),
          discountAmount: Number(o.discountAmount),
          deliveryCharge: Number(o.deliveryCharge),
          total: Number(o.total),
          items: (o.items || []).map((it) => ({
            ...it,
            unitPrice: Number(it.unitPrice),
            subtotal: Number(it.subtotal),
          })),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/customer-auth/profile
 * Update customer profile (name, email, phone, gender, profilePhoto, default address fields)
 */
export const updateCustomerProfile = async (req, res, next) => {
  try {
    const { name, email, phone, gender, profilePhoto, address, city, state, pincode } = req.body;

    const data = {};
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2) {
        return sendError(res, {
          message: 'Name must be at least 2 characters.',
          statusCode: 400,
        });
      }
      data.name = cleanName;
    }

    if (email !== undefined) {
      const cleanEmail = email ? String(email).trim().toLowerCase() : null;
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return sendError(res, {
          message: 'Please enter a valid email address.',
          statusCode: 400,
        });
      }
      if (cleanEmail) {
        const duplicateEmail = await prisma.customer.findFirst({
          where: {
            email: cleanEmail,
            passwordHash: { not: null },
            id: { not: req.customer.id },
          },
        });
        if (duplicateEmail) {
          return sendError(res, {
            message: 'This email is already registered to another account.',
            statusCode: 409,
          });
        }
      }
      data.email = cleanEmail;
    }

    if (phone !== undefined) {
      const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
      if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
        return sendError(res, {
          message: 'Please enter a valid 10-digit Indian mobile number.',
          statusCode: 400,
        });
      }
      if (cleanPhone !== req.customer.phone) {
        const duplicatePhone = await prisma.customer.findUnique({
          where: { phone: cleanPhone },
        });
        if (duplicatePhone && duplicatePhone.id !== req.customer.id) {
          return sendError(res, {
            message: 'This mobile number is already registered to another account.',
            statusCode: 409,
          });
        }
        data.phone = cleanPhone;
      }
    }

    if (gender !== undefined) {
      const g = gender ? String(gender).trim() : '';
      if (!VALID_GENDERS.has(g)) {
        return sendError(res, { message: 'Invalid gender selection.', statusCode: 400 });
      }
      data.gender = g || null;
    }

    if (profilePhoto !== undefined) {
      data.profilePhoto = profilePhoto ? String(profilePhoto).trim() : null;
    }

    if (address !== undefined) data.address = String(address).trim();
    if (city !== undefined) data.city = String(city).trim();
    if (state !== undefined) data.state = String(state).trim();
    if (pincode !== undefined) data.pincode = String(pincode).trim();

    const updated = await prisma.customer.update({
      where: { id: req.customer.id },
      data,
      select: SAFE_CUSTOMER_SELECT,
    });

    return sendSuccess(res, {
      message: 'Profile updated successfully.',
      data: { customer: updated },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/customer-auth/change-password
 * Verify current password via bcrypt and update to new password hash
 */
export const changeCustomerPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return sendError(res, {
        message: 'Current password, new password, and confirmation are required.',
        statusCode: 400,
      });
    }

    if (String(newPassword).length < 6) {
      return sendError(res, {
        message: 'New password must be at least 6 characters long.',
        statusCode: 400,
      });
    }

    if (String(newPassword) !== String(confirmPassword)) {
      return sendError(res, {
        message: 'New password and confirmation do not match.',
        statusCode: 400,
      });
    }

    const customer = await prisma.customer.findUnique({
      where: { id: req.customer.id },
      select: { id: true, passwordHash: true },
    });

    if (!customer || !customer.passwordHash) {
      return sendError(res, {
        message: 'Password management is unavailable for this account.',
        statusCode: 400,
      });
    }

    const isMatch = await bcrypt.compare(String(currentPassword), customer.passwordHash);
    if (!isMatch) {
      return sendError(res, {
        message: 'Current password is incorrect.',
        statusCode: 401,
      });
    }

    const nextHash = await bcrypt.hash(String(newPassword), 12);
    await prisma.customer.update({
      where: { id: customer.id },
      data: { passwordHash: nextHash },
    });

    return sendSuccess(res, {
      message: 'Password updated successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/customer-auth/upload-photo
 * Image-only avatar upload endpoint for authenticated customer
 */
export const uploadCustomerPhoto = async (req, res, next) => {
  if (!req.file) {
    return sendError(res, { message: 'No image provided.', statusCode: 400 });
  }
  if (!req.file.mimetype.startsWith('image/')) {
    return sendError(res, { message: 'Only image files are allowed for profile photos.', statusCode: 400 });
  }
  return uploadMediaDirect(req, res, next);
};
