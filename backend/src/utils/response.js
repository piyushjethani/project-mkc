/**
 * Standard JSON Response Envelope
 * Success: { success: true, message: string, data: any, meta?: object }
 * Failure: { success: false, message: string, errors?: any }
 */

export const sendSuccess = (res, { data = null, message = 'Success', meta = undefined, statusCode = 200 }) => {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
};

export const sendError = (res, { message = 'Internal Server Error', errors = undefined, statusCode = 500 }) => {
  const payload = {
    success: false,
    message,
  };
  if (errors !== undefined) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
};
