import prisma from '../config/prisma.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { computeDiscountedPrice } from '../utils/pricing.js';

async function getOrCreateCustomerCart(customerId) {
  let cart = await prisma.cart.findUnique({
    where: { customerId },
  });

  if (!cart) {
    cart = await prisma.cart.create({
      data: {
        customerId,
        cartToken: `customer-${customerId}`,
      },
    });
  }

  return cart;
}

async function loadFormattedCart(customerId) {
  const cart = await getOrCreateCustomerCart(customerId);

  const rawItems = await prisma.cartItem.findMany({
    where: { cartId: cart.id },
    orderBy: { createdAt: 'asc' },
    include: {
      product: {
        include: {
          images: {
            orderBy: [{ isPrimary: 'desc' }, { displayOrder: 'asc' }],
            take: 25,
          },
          colorVariants: {
            select: { colorId: true, title: true, slug: true },
          },
        },
      },
      variant: {
        include: {
          color: true,
          size: true,
        },
      },
    },
  });

  const staleIds = [];
  const items = [];
  let subtotal = 0;
  let totalItems = 0;

  for (const row of rawItems) {
    const product = row.product;
    const variant = row.variant;

    if (!product || !variant || product.deletedAt || product.status !== 'PUBLISHED' || variant.stock <= 0) {
      staleIds.push(row.id);
      continue;
    }

    const validQty = Math.min(row.quantity, variant.stock);
    if (validQty !== row.quantity) {
      await prisma.cartItem.update({
        where: { id: row.id },
        data: { quantity: validQty },
      });
    }

    const effectiveMrp = variant.priceOverride
      ? Number(variant.priceOverride)
      : Number(product.basePrice);
    const price = computeDiscountedPrice(
      effectiveMrp,
      product.discountType,
      product.discountValue
    );

    const lineSubtotal = price * validQty;
    subtotal += lineSubtotal;
    totalItems += validQty;
    const colorMeta = product.colorVariants?.find((cv) => cv.colorId === variant.colorId);
    const resolvedTitle = colorMeta?.title || product.name;
    const resolvedSlug = colorMeta?.slug || product.slug;

    items.push({
      id: row.id,
      productId: product.id,
      variantId: variant.id,
      name: resolvedTitle,
      title: resolvedTitle,
      slug: resolvedSlug,
      sku: variant.sku || product.sku,
      colorId: variant.colorId,
      color: variant.color?.name || 'Classic',
      colorName: variant.color?.name || 'Classic',
      sizeId: variant.sizeId,
      size: variant.size?.name || 'Free Size',
      sizeName: variant.size?.name || 'Free Size',
      image:
        product.images?.find((img) => img.colorId && img.colorId === variant.colorId)?.url ||
        product.images?.[0]?.url ||
        '/logo/muskan-logo.webp',
      price,
      mrp: effectiveMrp,
      quantity: validQty,
      stock: variant.stock,
      subtotal: lineSubtotal,
      applyDeliveryCharge: product.freeDelivery ? false : product.applyDeliveryCharge !== false,
      freeDelivery: Boolean(product.freeDelivery),
    });
  }

  if (staleIds.length > 0) {
    await prisma.cartItem.deleteMany({
      where: { id: { in: staleIds } },
    });
  }

  return {
    id: cart.id,
    items,
    subtotal,
    totalItems,
  };
}

/**
 * GET /api/cart
 * Protected: Return authenticated user's persisted shopping cart
 */
export const getCustomerCart = async (req, res, next) => {
  try {
    const cart = await loadFormattedCart(req.customer.id);
    return sendSuccess(res, {
      message: 'Cart fetched successfully.',
      data: cart,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/cart/items
 * Protected: Add item or merge/increment quantity for existing variant
 */
export const addCustomerCartItem = async (req, res, next) => {
  try {
    const { variantId, productId, quantity = 1 } = req.body;

    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: {
        product: true,
        color: true,
        size: true,
      },
    });

    if (!variant || !variant.product || variant.product.deletedAt || variant.product.status !== 'PUBLISHED') {
      return sendError(res, {
        message: 'Selected product variant is no longer available.',
        statusCode: 404,
      });
    }

    if (productId && variant.productId !== productId) {
      return sendError(res, {
        message: 'Selected variant does not match the specified product.',
        statusCode: 400,
      });
    }

    if (variant.stock <= 0) {
      return sendError(res, {
        message: 'This selected variant is currently out of stock.',
        statusCode: 400,
      });
    }

    const cart = await getOrCreateCustomerCart(req.customer.id);

    const existingItem = await prisma.cartItem.findUnique({
      where: {
        cartId_variantId: {
          cartId: cart.id,
          variantId: variant.id,
        },
      },
    });

    const requestedTotal = (existingItem?.quantity || 0) + quantity;
    const finalQuantity = Math.min(variant.stock, Math.max(1, requestedTotal));
    const cappedToStock = requestedTotal > variant.stock;

    if (existingItem) {
      await prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: finalQuantity },
      });
    } else {
      await prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: variant.productId,
          variantId: variant.id,
          quantity: finalQuantity,
        },
      });
    }

    const updatedCart = await loadFormattedCart(req.customer.id);

    return sendSuccess(res, {
      statusCode: existingItem ? 200 : 201,
      message: 'Product added to your cart successfully.',
      data: {
        ...updatedCart,
        mergedExisting: Boolean(existingItem),
        cappedToStock,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/cart/items/:variantId
 * Protected: Update item quantity or remove if <= 0
 */
export const updateCustomerCartItem = async (req, res, next) => {
  try {
    const { variantId } = req.params;
    const { quantity } = req.body;
    const cart = await getOrCreateCustomerCart(req.customer.id);

    if (quantity <= 0) {
      await prisma.cartItem.deleteMany({
        where: { cartId: cart.id, variantId },
      });
      const updated = await loadFormattedCart(req.customer.id);
      return sendSuccess(res, {
        message: 'Item removed from cart.',
        data: updated,
      });
    }

    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });

    if (!variant || !variant.product || variant.product.deletedAt || variant.product.status !== 'PUBLISHED') {
      await prisma.cartItem.deleteMany({
        where: { cartId: cart.id, variantId },
      });
      const updated = await loadFormattedCart(req.customer.id);
      return sendError(res, {
        message: 'Product variant is no longer available.',
        statusCode: 404,
      });
    }

    const clampedQty = Math.min(variant.stock, quantity);
    await prisma.cartItem.upsert({
      where: {
        cartId_variantId: {
          cartId: cart.id,
          variantId,
        },
      },
      update: { quantity: clampedQty },
      create: {
        cartId: cart.id,
        productId: variant.productId,
        variantId,
        quantity: clampedQty,
      },
    });

    const updated = await loadFormattedCart(req.customer.id);
    return sendSuccess(res, {
      message: quantity > variant.stock ? `Quantity capped at available stock (${variant.stock}).` : 'Cart updated.',
      data: {
        ...updated,
        cappedToStock: quantity > variant.stock,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/cart/items/:variantId
 * Protected: Remove a single variant from authenticated user's cart
 */
export const removeCustomerCartItem = async (req, res, next) => {
  try {
    const { variantId } = req.params;
    const cart = await getOrCreateCustomerCart(req.customer.id);

    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id, variantId },
    });

    const updated = await loadFormattedCart(req.customer.id);
    return sendSuccess(res, {
      message: 'Item removed from cart.',
      data: updated,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/cart
 * Protected: Clear authenticated user's cart
 */
export const clearCustomerCart = async (req, res, next) => {
  try {
    const cart = await getOrCreateCustomerCart(req.customer.id);
    await prisma.cartItem.deleteMany({
      where: { cartId: cart.id },
    });

    return sendSuccess(res, {
      message: 'Cart cleared.',
      data: {
        id: cart.id,
        items: [],
        subtotal: 0,
        totalItems: 0,
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/cart/validate
 * Validate cart items against current DB prices and stock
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

      const effectiveMrp = variant.priceOverride
        ? Number(variant.priceOverride)
        : Number(variant.product.basePrice);
      const dbPrice = computeDiscountedPrice(
        effectiveMrp,
        variant.product.discountType,
        variant.product.discountValue
      );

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
        slug: variant.product.slug,
        sku: variant.sku,
        color: variant.color.name,
        size: variant.size.name,
        image: variant.product.images?.[0]?.url || item.image,
        price: dbPrice,
        quantity: availableQty,
        stock: variant.stock,
        subtotal: itemTotal,
        applyDeliveryCharge: variant.product.freeDelivery
          ? false
          : variant.product.applyDeliveryCharge !== false,
        freeDelivery: Boolean(variant.product.freeDelivery),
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
