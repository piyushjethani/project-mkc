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
