import { z } from 'zod';
import { SHIPPING_CHARGE_MODES } from '../services/deliveryCharge.service.js';

export const updateShippingSettingsSchema = {
  body: z.object({
    defaultDeliveryCharge: z.coerce
      .number({ invalid_type_error: 'Default delivery charge must be a valid number' })
      .finite()
      .min(0, 'Default delivery charge cannot be negative')
      .max(100000, 'Default delivery charge is unrealistically high'),
    freeShippingEnabled: z.boolean({
      invalid_type_error: 'Free delivery enabled must be true or false',
    }),
    freeShippingThreshold: z.coerce
      .number({ invalid_type_error: 'Free delivery threshold must be a valid number' })
      .finite()
      .min(0, 'Free delivery threshold cannot be negative')
      .max(10000000, 'Free delivery threshold is too large'),
    shippingChargeMode: z.enum(SHIPPING_CHARGE_MODES, {
      errorMap: () => ({
        message: `Shipping calculation mode must be one of: ${SHIPPING_CHARGE_MODES.join(', ')}`,
      }),
    }),
  }),
};
