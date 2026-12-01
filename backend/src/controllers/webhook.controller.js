import { sendSuccess, sendError } from '../utils/response.js';
import { processCourierWebhook } from '../services/courier.service.js';

/**
 * POST /api/webhooks/courier
 * Public Webhook Receiver for Courier Partners (Shiprocket / Delhivery / BlueDart / Generic)
 */
export const handleCourierWebhook = async (req, res, next) => {
  try {
    const configuredSecret = process.env.COURIER_WEBHOOK_SECRET;
    if (configuredSecret) {
      const providedSecret =
        req.headers['x-api-key'] ||
        req.headers['x-webhook-token'] ||
        req.headers['x-shiprocket-token'];

      if (providedSecret !== configuredSecret) {
        return sendError(res, {
          message: 'Unauthorized webhook signature/token.',
          statusCode: 401,
        });
      }
    }

    const result = await processCourierWebhook(req.body);

    if (!result.matched) {
      return sendError(res, {
        message: result.reason || 'Order not matched for webhook update.',
        statusCode: 404,
      });
    }

    return sendSuccess(res, {
      message: 'Courier status webhook processed successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
