import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { sendError } from '../utils/response.js';

export class AppError extends Error {
  constructor(message, statusCode = 400, errors = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export const notFoundHandler = (req, res, next) => {
  return sendError(res, {
    message: `Resource not found: ${req.method} ${req.originalUrl}`,
    statusCode: 404,
  });
};

export const errorHandler = (err, req, res, next) => {
  console.error(`[Error] ${req.method} ${req.url}:`, err);

  // 1. Zod Validation Error
  if (err instanceof ZodError) {
    const formattedErrors = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    return sendError(res, {
      message: 'Validation failed',
      errors: formattedErrors,
      statusCode: 422,
    });
  }

  // 2. Prisma Database Errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = err.meta?.target || 'field';
      return sendError(res, {
        message: `A record with this ${target} already exists.`,
        statusCode: 409,
      });
    }
    if (err.code === 'P2025') {
      return sendError(res, {
        message: 'The requested record was not found.',
        statusCode: 404,
      });
    }
  }

  // 3. Custom Application Error
  if (err instanceof AppError) {
    return sendError(res, {
      message: err.message,
      errors: err.errors,
      statusCode: err.statusCode,
    });
  }

  // 4. Default Internal Server Error
  const isDev = process.env.NODE_ENV === 'development';
  return sendError(res, {
    message: isDev ? err.message : 'An unexpected server error occurred.',
    errors: isDev ? err.stack : undefined,
    statusCode: 500,
  });
};
