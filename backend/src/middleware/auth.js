import prisma from '../config/prisma.js';
import { verifyToken } from '../utils/token.js';
import { sendError } from '../utils/response.js';

export const requireAuth = async (req, res, next) => {
  try {
    let token = req.cookies?.token;

    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        token = parts[1];
      }
    }

    if (!token) {
      return sendError(res, {
        message: 'Authentication required. Please log in.',
        statusCode: 401,
      });
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      return sendError(res, {
        message: 'Invalid or expired session. Please log in again.',
        statusCode: 401,
      });
    }

    const admin = await prisma.admin.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        lastLoginAt: true,
      },
    });

    if (!admin || !admin.isActive) {
      return sendError(res, {
        message: 'Account is inactive or does not exist.',
        statusCode: 401,
      });
    }

    req.admin = admin;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.admin) {
      return sendError(res, {
        message: 'Authentication required.',
        statusCode: 401,
      });
    }

    if (!allowedRoles.includes(req.admin.role)) {
      return sendError(res, {
        message: 'Forbidden. You do not have permission to access this resource.',
        statusCode: 403,
      });
    }

    return next();
  };
};

export const requireCustomerAuth = async (req, res, next) => {
  try {
    let token = req.cookies?.customer_token;

    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        token = parts[1];
      }
    }

    if (!token) {
      return sendError(res, {
        message: 'Please sign in to your account to continue.',
        statusCode: 401,
      });
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      return sendError(res, {
        message: 'Your session has expired. Please sign in again.',
        statusCode: 401,
      });
    }

    if (decoded.type !== 'CUSTOMER') {
      return sendError(res, {
        message: 'Please sign in with a customer account.',
        statusCode: 401,
      });
    }

    const customer = await prisma.customer.findUnique({
      where: { id: decoded.id },
      select: {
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
      },
    });

    if (!customer) {
      return sendError(res, {
        message: 'Customer account not found.',
        statusCode: 401,
      });
    }

    req.customer = customer;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const optionalCustomerAuth = async (req, res, next) => {
  try {
    let token = req.cookies?.customer_token;

    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        token = parts[1];
      }
    }

    if (token) {
      try {
        const decoded = verifyToken(token);
        if (decoded?.type === 'CUSTOMER' && decoded?.id) {
          const customer = await prisma.customer.findUnique({
            where: { id: decoded.id },
            select: { id: true, name: true, phone: true, email: true },
          });
          if (customer) {
            req.customer = customer;
          }
        }
      } catch {
        // Ignore expired/invalid optional customer token
      }
    }

    return next();
  } catch (error) {
    return next(error);
  }
};

