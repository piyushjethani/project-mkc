import { create } from 'zustand';
import { io } from 'socket.io-client';
import {
  clearAllNotifications as clearAllApi,
  dismissNotification as dismissNotificationApi,
  getMyNotifications,
  getMyUnreadNotificationCount,
  markAllNotificationsAsRead as markAllApi,
  markNotificationAsRead as markReadApi,
  trackNotificationClick as trackClickApi,
} from '@/services/notification.service';
import { getApiAccessToken } from '@/services/api';

let socketClient = null;
let fallbackInterval = null;
let activeCustomerKey = null;

function getSocketOrigin() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
  return apiUrl.replace(/\/api\/?$/, '');
}

export const useNotificationStore = create((set, get) => ({
  notifications: [],
  unreadCount: 0,
  meta: { total: 0, page: 1, limit: 15, totalPages: 1 },
  loading: false,
  initialized: false,
  socketConnected: false,

  fetchNotifications: async ({ page = 1, limit = 15, filter = 'all' } = {}) => {
    set({ loading: true });
    try {
      const data = await getMyNotifications({ page, limit, filter });
      set({
        notifications: Array.isArray(data?.notifications) ? data.notifications : [],
        unreadCount: Number(data?.unreadCount || 0),
        meta: data?.meta || { total: 0, page, limit, totalPages: 1 },
        initialized: true,
        loading: false,
      });
      return data;
    } catch {
      set({ loading: false, initialized: true });
      return null;
    }
  },

  refreshUnreadCount: async () => {
    try {
      const data = await getMyUnreadNotificationCount();
      if (data && typeof data.unreadCount === 'number') {
        set({ unreadCount: data.unreadCount });
      }
    } catch {
      // Ignore silent polling errors when unauthenticated or offline
    }
  },

  connectRealtime: (customerId = null) => {
    if (typeof window === 'undefined') return;
    if (socketClient && socketClient.connected && activeCustomerKey === customerId) {
      return;
    }

    if (socketClient) {
      socketClient.disconnect();
      socketClient = null;
    }
    if (fallbackInterval) {
      clearInterval(fallbackInterval);
      fallbackInterval = null;
    }

    activeCustomerKey = customerId;
    const token = getApiAccessToken();

    try {
      socketClient = io(getSocketOrigin(), {
        path: '/socket.io',
        withCredentials: true,
        transports: ['websocket', 'polling'],
        auth: token ? { token } : undefined,
        reconnection: true,
        reconnectionDelay: 2500,
      });

      socketClient.on('connect', () => {
        set({ socketConnected: true });
        if (customerId) {
          socketClient.emit('notifications:subscribe', { customerId });
        }
      });

      socketClient.on('disconnect', () => {
        set({ socketConnected: false });
      });

      socketClient.on('notification:new', () => {
        // Refresh full list so user_notification ID & unread count stay authoritative with MySQL
        get().fetchNotifications({ page: 1, limit: 15 });
      });

      socketClient.on('notification:count', (payload) => {
        if (payload && typeof payload.unreadCount === 'number') {
          set({ unreadCount: payload.unreadCount });
        }
      });
    } catch {
      set({ socketConnected: false });
    }

    // Resilient background sync every 45s if websocket reconnects slowly
    fallbackInterval = setInterval(() => {
      if (!get().socketConnected) {
        get().refreshUnreadCount();
      }
    }, 45 * 1000);
  },

  hydrateNotifications: async (customerId = null) => {
    get().connectRealtime(customerId);
    return get().fetchNotifications({ page: 1, limit: 15 });
  },

  markAsRead: async (id) => {
    if (!id) return;
    try {
      const data = await markReadApi(id);
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === id || n.notificationId === id
            ? { ...n, isRead: true, readAt: new Date().toISOString() }
            : n
        ),
        unreadCount:
          typeof data?.unreadCount === 'number'
            ? data.unreadCount
            : Math.max(0, state.unreadCount - 1),
      }));
    } catch {
      // ignore
    }
  },

  markAllAsRead: async () => {
    try {
      await markAllApi();
      const nowIso = new Date().toISOString();
      set((state) => ({
        notifications: state.notifications.map((n) => ({
          ...n,
          isRead: true,
          readAt: n.readAt || nowIso,
        })),
        unreadCount: 0,
      }));
      return true;
    } catch {
      return false;
    }
  },

  trackClick: async (id) => {
    if (!id) return;
    try {
      const data = await trackClickApi(id);
      const nowIso = new Date().toISOString();
      set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === id || n.notificationId === id
            ? { ...n, isRead: true, readAt: n.readAt || nowIso, isClicked: true }
            : n
        ),
        unreadCount:
          typeof data?.unreadCount === 'number' ? data.unreadCount : state.unreadCount,
      }));
    } catch {
      // ignore
    }
  },

  dismissNotification: async (id) => {
    if (!id) return;
    try {
      const data = await dismissNotificationApi(id);
      set((state) => ({
        notifications: state.notifications.filter(
          (n) => n.id !== id && n.notificationId !== id
        ),
        unreadCount:
          typeof data?.unreadCount === 'number' ? data.unreadCount : state.unreadCount,
      }));
      return true;
    } catch {
      return false;
    }
  },

  clearAllNotifications: async () => {
    try {
      await clearAllApi();
      set((state) => ({
        notifications: [],
        unreadCount: 0,
        meta: { ...state.meta, total: 0, totalPages: 1, page: 1 },
      }));
      return true;
    } catch {
      return false;
    }
  },

  resetNotifications: () => {
    if (socketClient) {
      socketClient.disconnect();
      socketClient = null;
    }
    if (fallbackInterval) {
      clearInterval(fallbackInterval);
      fallbackInterval = null;
    }
    activeCustomerKey = null;
    set({
      notifications: [],
      unreadCount: 0,
      meta: { total: 0, page: 1, limit: 15, totalPages: 1 },
      loading: false,
      initialized: false,
      socketConnected: false,
    });
  },
}));
