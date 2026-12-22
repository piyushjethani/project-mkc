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

  // 1. Zod Validation Error (compatible with Zod v3 .errors and Zod v4 .issues)
  if (err instanceof ZodError || err?.name === 'ZodError') {
    const issues = Array.isArray(err.issues)
      ? err.issues
      : Array.isArray(err.errors)
      ? err.errors
      : [];
    const formattedErrors = issues.map((e) => ({
      field: Array.isArray(e.path) ? e.path.join('.') : '',
      message: e.message,
    }));
    return sendError(res, {
      message: formattedErrors[0]?.message || 'Validation failed',
      errors: formattedErrors,
      statusCode: 422,
    });
  }

  // 2. Prisma Database Errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2000') {
      const col = err.meta?.column_name || 'field';
      return sendError(res, {
        message: `The provided value for "${col}" is too long.`,
        statusCode: 400,
      });
    }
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
