import bcrypt from 'bcryptjs';
import prisma from '../config/prisma.js';
import { generateToken, getCookieOptions } from '../utils/token.js';
import { sendSuccess, sendError } from '../utils/response.js';

/**
 * POST /api/auth/login
 * Authenticate admin and return HTTP-only cookie + user profile
 */
export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const admin = await prisma.admin.findUnique({
      where: { email },
    });

    if (!admin || !admin.isActive) {
      return sendError(res, {
        message: 'Invalid email or password.',
        statusCode: 401,
      });
    }

    const isMatch = await bcrypt.compare(password, admin.passwordHash);
    if (!isMatch) {
      return sendError(res, {
        message: 'Invalid email or password.',
        statusCode: 401,
      });
    }

    // Update last login timestamp
    await prisma.admin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    // Generate JWT token
    const token = generateToken({
      id: admin.id,
      email: admin.email,
      role: admin.role,
    });

    // Set secure HTTP-only cookie
    res.cookie('token', token, getCookieOptions());

    return sendSuccess(res, {
      message: 'Logged in successfully.',
      data: {
        admin: {
          id: admin.id,
          name: admin.name,
          email: admin.email,
          role: admin.role,
          lastLoginAt: admin.lastLoginAt,
        },
        token,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/logout
 * Clear HTTP-only cookie
 */
export const logout = async (req, res) => {
  res.clearCookie('token', {
    ...getCookieOptions(),
    maxAge: 0,
  });

  return sendSuccess(res, {
    message: 'Logged out successfully.',
    data: null,
  });
};

/**
 * GET /api/auth/me
 * Get current authenticated admin user
 */
export const me = async (req, res) => {
  return sendSuccess(res, {
    message: 'Session verified.',
    data: {
      admin: req.admin,
    },
  });
};

/**
 * POST /api/auth/change-password
 * Change password for current authenticated admin
 */
export const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const adminId = req.admin.id;

    const admin = await prisma.admin.findUnique({
      where: { id: adminId },
    });

    if (!admin) {
      return sendError(res, { message: 'Admin not found.', statusCode: 404 });
    }

    const isMatch = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!isMatch) {
      return sendError(res, {
        message: 'Current password is incorrect.',
        statusCode: 400,
      });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await prisma.admin.update({
      where: { id: adminId },
      data: { passwordHash: newHash },
    });

    return sendSuccess(res, {
      message: 'Password changed successfully.',
      data: null,
    });
  } catch (error) {
    next(error);
  }
};
