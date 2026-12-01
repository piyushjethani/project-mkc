import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { generateToken, getCookieOptions } from '../utils/token.js';
import { sendSuccess, sendError } from '../utils/response.js';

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
        })
      : await prisma.customer.create({
          data: {
            name: cleanName,
            phone: cleanPhone,
            email: cleanEmail,
            passwordHash,
            lastLoginAt: new Date(),
          },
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
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          address: customer.address,
          city: customer.city,
          state: customer.state,
          pincode: customer.pincode,
        },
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

    await prisma.customer.update({
      where: { id: customer.id },
      data: { lastLoginAt: new Date() },
    });

    const token = generateToken({
      id: customer.id,
      phone: customer.phone,
      type: 'CUSTOMER',
    });

    res.cookie('customer_token', token, getCookieOptions());

    return sendSuccess(res, {
      message: 'Signed in successfully.',
      data: {
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          address: customer.address,
          city: customer.city,
          state: customer.state,
          pincode: customer.pincode,
        },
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
      take: 20,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        shipmentStatus: true,
        paymentMethod: true,
        paymentStatus: true,
        total: true,
        courier: true,
        trackingNumber: true,
        awbCode: true,
        trackingUrl: true,
        estimatedDelivery: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            productName: true,
            colorName: true,
            sizeName: true,
            quantity: true,
            productImage: true,
          },
        },
      },
    });

    return sendSuccess(res, {
      message: 'Customer session verified.',
      data: {
        customer: req.customer,
        orders: orders.map((o) => ({
          ...o,
          total: Number(o.total),
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * PATCH /api/customer-auth/profile
 * Update customer profile & saved delivery address
 */
export const updateCustomerProfile = async (req, res, next) => {
  try {
    const { name, email, address, city, state, pincode } = req.body;

    const data = {};
    if (name !== undefined) data.name = String(name).trim();
    if (email !== undefined) data.email = email ? String(email).trim().toLowerCase() : null;
    if (address !== undefined) data.address = String(address).trim();
    if (city !== undefined) data.city = String(city).trim();
    if (state !== undefined) data.state = String(state).trim();
    if (pincode !== undefined) data.pincode = String(pincode).trim();

    const updated = await prisma.customer.update({
      where: { id: req.customer.id },
      data,
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        state: true,
        pincode: true,
      },
    });

    return sendSuccess(res, {
      message: 'Profile updated successfully.',
      data: { customer: updated },
    });
  } catch (error) {
    next(error);
  }
};
