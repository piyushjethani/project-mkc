const PENDING_CART_KEY = 'mc_pending_cart_action';
const PENDING_TTL_MS = 30 * 60 * 1000; // 30 minutes

const consumedKeys = new Set();

export function savePendingCartAction(action) {
  if (typeof window === 'undefined' || !action?.variantId) return;
  try {
    const payload = {
      id: `${action.variantId}-${Date.now()}`,
      productId: action.productId || '',
      variantId: action.variantId,
      productSlug: action.productSlug || action.slug || '',
      colorId: action.colorId || '',
      colorName: action.colorName || action.color || '',
      sizeId: action.sizeId || '',
      sizeName: action.sizeName || action.size || '',
      quantity: Math.max(1, Number(action.quantity) || 1),
      name: action.name || action.title || 'Selected Outfit',
      price: Number(action.price) || 0,
      image: action.image || '',
      sku: action.sku || '',
      returnPath:
        action.returnPath && action.returnPath.startsWith('/')
          ? action.returnPath
          : '/',
      createdAt: Date.now(),
    };
    window.sessionStorage.setItem(PENDING_CART_KEY, JSON.stringify(payload));
  } catch {}
}

export function getPendingCartAction() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_CART_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.variantId || !parsed?.createdAt) {
      window.sessionStorage.removeItem(PENDING_CART_KEY);
      return null;
    }
    if (Date.now() - Number(parsed.createdAt) > PENDING_TTL_MS) {
      window.sessionStorage.removeItem(PENDING_CART_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingCartAction() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_CART_KEY);
  } catch {}
}

/**
 * Atomically claim the pending cart action so StrictMode double-effects
 * or rapid re-renders never submit duplicate cart API calls.
 */
export function claimPendingCartAction(predicate = null) {
  const pending = getPendingCartAction();
  if (!pending) return null;
  if (predicate && !predicate(pending)) return null;
  if (consumedKeys.has(pending.id)) return null;

  consumedKeys.add(pending.id);
  clearPendingCartAction();
  return pending;
}
