import { create } from 'zustand';
import { toast } from 'sonner';
import {
  getServerCart,
  addServerCartItem,
  updateServerCartItem,
  removeServerCartItem,
  clearServerCart,
} from '@/services/cart.service';

// Clear any legacy localStorage cart cache so cart items are strictly user/server-scoped
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem('muskan-cart-storage');
  } catch {}
}

export const useCartStore = create((set, get) => ({
  items: [],
  isOpen: false,
  loading: false,
  adding: false,
  initialized: false,

  openCart: () => set({ isOpen: true }),
  closeCart: () => set({ isOpen: false }),
  toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),

  syncCart: async () => {
    set({ loading: true });
    try {
      const res = await getServerCart();
      const serverItems = Array.isArray(res?.data?.items) ? res.data.items : [];
      set({
        items: serverItems,
        loading: false,
        initialized: true,
      });
      return serverItems;
    } catch {
      set({
        items: [],
        loading: false,
        initialized: true,
      });
      return [];
    }
  },

  addItem: async (item) => {
    if (!item?.variantId) {
      throw new Error('Please select a valid product variant.');
    }
    if (get().adding) return null;

    set({ adding: true });
    try {
      const res = await addServerCartItem({
        variantId: item.variantId,
        productId: item.productId,
        quantity: item.quantity || 1,
      });
      const updatedItems = Array.isArray(res?.data?.items) ? res.data.items : get().items;
      set({
        items: updatedItems,
        initialized: true,
        adding: false,
      });
      return res?.data || { items: updatedItems };
    } catch (error) {
      set({ adding: false });
      throw error;
    }
  },

  updateQuantity: async (variantId, quantity) => {
    const prevItems = get().items;
    // Optimistic preview
    set({
      items:
        quantity <= 0
          ? prevItems.filter((i) => i.variantId !== variantId)
          : prevItems.map((i) => (i.variantId === variantId ? { ...i, quantity } : i)),
    });

    try {
      const res = await updateServerCartItem(variantId, quantity);
      const updatedItems = Array.isArray(res?.data?.items) ? res.data.items : [];
      set({ items: updatedItems });
      if (res?.data?.cappedToStock && res?.message) {
        toast.info(res.message);
      }
      return res?.data;
    } catch (error) {
      set({ items: prevItems });
      toast.error(error?.message || 'Unable to update cart quantity.');
      return null;
    }
  },

  removeItem: async (variantId) => {
    const prevItems = get().items;
    set({ items: prevItems.filter((i) => i.variantId !== variantId) });
    try {
      const res = await removeServerCartItem(variantId);
      const updatedItems = Array.isArray(res?.data?.items) ? res.data.items : [];
      set({ items: updatedItems });
      return res?.data;
    } catch (error) {
      set({ items: prevItems });
      toast.error(error?.message || 'Unable to remove item from cart.');
      return null;
    }
  },

  clearCart: async () => {
    const prevItems = get().items;
    set({ items: [] });
    try {
      await clearServerCart();
    } catch (error) {
      set({ items: prevItems });
      toast.error(error?.message || 'Unable to clear cart.');
    }
  },

  resetCartState: () => {
    set({
      items: [],
      isOpen: false,
      loading: false,
      adding: false,
      initialized: true,
    });
  },

  getTotalItems: () => {
    return get().items.reduce((total, item) => total + (Number(item.quantity) || 0), 0);
  },

  getSubtotal: () => {
    return get().items.reduce(
      (total, item) => total + (Number(item.price) || 0) * (Number(item.quantity) || 0),
      0
    );
  },
}));
