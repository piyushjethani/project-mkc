import { Server as SocketIOServer } from 'socket.io';
import cookie from 'cookie';
import { resolveCustomerFromRequest, resolveLegacyAdmin, resolveSupabaseUser } from '../middleware/auth.js';

let ioInstance = null;

function parseCookies(cookieHeader = '') {
  if (!cookieHeader || typeof cookieHeader !== 'string') return {};
  try {
    return cookie.parse(cookieHeader);
  } catch {
    const out = {};
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        out[key] = decodeURIComponent(val);
      }
    }
    return out;
  }
}

export function initSocketServer(httpServer, allowedOrigins = []) {
  if (ioInstance) return ioInstance;

  ioInstance = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        const isAllowedProd = allowedOrigins.includes(normalized);
        const isLocalDev =
          process.env.NODE_ENV !== 'production' &&
          (/^http:\/\/localhost:\d+$/.test(normalized) ||
            /^http:\/\/127\.0\.0\.1:\d+$/.test(normalized));
        if (isAllowedProd || isLocalDev) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  ioInstance.use(async (socket, next) => {
    try {
      const parsedCookies = parseCookies(socket.handshake?.headers?.cookie || '');
      const authToken = socket.handshake?.auth?.token || null;
      const fakeReq = {
        cookies: parsedCookies,
        headers: authToken
          ? { authorization: `Bearer ${authToken}` }
          : socket.handshake?.headers || {},
      };

      const customer = await resolveCustomerFromRequest(fakeReq, null).catch(() => null);
      if (customer?.id) {
        socket.data.customerId = customer.id;
        socket.data.customer = customer;
      }

      const legacyAdminToken = parsedCookies?.token || authToken || null;
      const legacyAdmin = legacyAdminToken ? await resolveLegacyAdmin(legacyAdminToken).catch(() => null) : null;
      if (legacyAdmin) {
        socket.data.admin = legacyAdmin;
      } else {
        const sbToken = authToken || parsedCookies?.mc_access_token || null;
        if (sbToken) {
          const sbUser = await resolveSupabaseUser(sbToken).catch(() => null);
          if (sbUser?.role === 'admin') {
            socket.data.admin = { id: String(sbUser.id), email: sbUser.email, role: 'SUPER_ADMIN' };
          }
        }
      }
      return next();
    } catch {
      return next();
    }
  });

  ioInstance.on('connection', (socket) => {
    const customerId = socket.data?.customerId;
    if (customerId) {
      socket.join(`customer:${customerId}`);
      socket.join('audience:ALL_USERS');
      socket.join('audience:LOGGED_IN_USERS');
    }

    if (socket.data?.admin) {
      socket.join('admin:alerts');
    }

    socket.on('notifications:subscribe', (payload) => {
      const explicitId = payload?.customerId;
      if (customerId && (!explicitId || explicitId === customerId)) {
        socket.join(`customer:${customerId}`);
      }
    });
  });

  return ioInstance;
}

export function getSocketServer() {
  return ioInstance;
}

export function emitNotificationToCustomers(customerIds = [], payload = {}) {
  if (!ioInstance || !Array.isArray(customerIds) || customerIds.length === 0) return 0;
  let emitted = 0;
  for (const customerId of customerIds) {
    if (!customerId) continue;
    ioInstance.to(`customer:${customerId}`).emit('notification:new', payload);
    emitted += 1;
  }
  return emitted;
}

export function emitNotificationCountUpdate(customerId, unreadCount) {
  if (!ioInstance || !customerId) return;
  ioInstance.to(`customer:${customerId}`).emit('notification:count', { unreadCount });
}

export function emitAdminLowStockNotification(payload = {}) {
  if (!ioInstance) return;
  ioInstance.to('admin:alerts').emit('admin:low-stock', payload);
}

export function emitAdminLowStockUnreadCount(unreadCount) {
  if (!ioInstance) return;
  ioInstance.to('admin:alerts').emit('admin:low-stock-count', { unreadCount });
}

export function emitAdminNewReview(payload = {}) {
  if (!ioInstance) return;
  ioInstance.to('admin:alerts').emit('admin:new-review', payload);
}
