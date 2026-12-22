import api from './api';

export async function getServerCart() {
  return api.get('/cart');
}

export async function addServerCartItem({ variantId, productId, quantity = 1 }) {
  return api.post('/cart/items', {
    variantId,
    ...(productId ? { productId } : {}),
    quantity,
  });
}

export async function updateServerCartItem(variantId, quantity) {
  return api.patch(`/cart/items/${encodeURIComponent(variantId)}`, { quantity });
}

export async function removeServerCartItem(variantId) {
  return api.delete(`/cart/items/${encodeURIComponent(variantId)}`);
}

export async function clearServerCart() {
  return api.delete('/cart');
}
