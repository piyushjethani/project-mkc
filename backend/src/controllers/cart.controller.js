import prisma from '../config/prisma.js';
import { sendSuccess } from '../utils/response.js';

/**
 * POST /api/cart/validate
 * Public: Validate guest cart items against current DB prices and stock
 */
export const validateCart = async (req, res, next) => {
  try {
    const { items = [] } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return sendSuccess(res, {
        data: {
          items: [],
          subtotal: 0,
          hasChanged: false,
          warnings: [],
        },
      });
    }

    const warnings = [];
    const validatedItems = [];
    let subtotal = 0;

    for (const item of items) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: item.variantId },
        include: {
          product: {
            include: {
              images: { where: { isPrimary: true }, take: 1 },
            },
          },
          color: true,
          size: true,
        },
      });

      if (!variant || variant.product.deletedAt || variant.product.status !== 'PUBLISHED') {
        warnings.push(`Item "${item.name || 'Selected product'}" is no longer available and was removed.`);
        continue;
      }

      const dbPrice = variant.priceOverride
        ? Number(variant.priceOverride)
        : Number(variant.product.basePrice);

      if (item.price && Number(item.price) !== dbPrice) {
        warnings.push(`Price for "${variant.product.name}" was updated from ₹${Number(item.price).toLocaleString('en-IN')} to ₹${dbPrice.toLocaleString('en-IN')}.`);
      }

      let availableQty = item.quantity;
      if (variant.stock <= 0) {
        warnings.push(`"${variant.product.name}" (${variant.size.name}) is currently out of stock.`);
        continue;
      } else if (variant.stock < item.quantity) {
        availableQty = variant.stock;
        warnings.push(`Only ${variant.stock} units available for "${variant.product.name}" (${variant.size.name}). Quantity adjusted.`);
      }

      const itemTotal = dbPrice * availableQty;
      subtotal += itemTotal;

      validatedItems.push({
        productId: variant.productId,
        variantId: variant.id,
        name: variant.product.name,
        sku: variant.sku,
        color: variant.color.name,
        size: variant.size.name,
        image: variant.product.images?.[0]?.url || item.image,
        price: dbPrice,
        quantity: availableQty,
        stock: variant.stock,
        subtotal: itemTotal,
      });
    }

    return sendSuccess(res, {
      message: 'Cart validated successfully.',
      data: {
        items: validatedItems,
        subtotal,
        hasChanged: warnings.length > 0,
        warnings,
      },
    });
  } catch (error) {
    next(error);
  }
};
