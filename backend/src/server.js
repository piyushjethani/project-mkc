import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import prisma from './config/prisma.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { sendSuccess } from './utils/response.js';
import apiRoutes from './routes/index.js';
import { startInvoiceRetryWorker } from './services/invoiceWorker.js';
import { startTrackingScheduler } from './services/tracking.scheduler.js';
import { startNotificationScheduler } from './services/notification.service.js';
import { startMarketingWorker } from './services/marketing.service.js';
import { initSocketServer } from './services/socket.service.js';
import { getOrInitStoreSettings } from './services/invoice.service.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env.local'), override: true });

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// Safely serialize Prisma BigInt values (e.g., paise fields on Invoice/CreditNote) in JSON responses
app.set('json replacer', (_key, value) => (typeof value === 'bigint' ? Number(value) : value));

// Security Headers
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

// Process safety & crash logging
process.on('uncaughtException', (err) => {
  console.error('[Server Crash] Uncaught Exception:', err.stack || err);
  if (process.env.NODE_ENV === 'production') {
    process.exit(1);
  }
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Server Crash] Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('exit', (code) => {
  console.log(`[Server] Process exiting with code: ${code}`);
});

// Periodic heartbeat to keep database pool active
setInterval(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.warn('[Database] Heartbeat reconnecting:', err.message);
    try {
      await prisma.$connect();
    } catch (_) {}
  }
}, 25000).unref();

const ALLOWED_ORIGINS = String(process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map((u) => u.trim().replace(/\/+$/, ''))
  .filter(Boolean);

// Strict CORS with exact frontend origin and credentials
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      const isAllowedProd = ALLOWED_ORIGINS.includes(normalized);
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
  })
);

app.use(compression());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// CSRF protection for cookie-authenticated browser requests (webhooks have no auth cookies)
app.use('/api', csrfProtection);

// Apply global rate limiting to all /api routes
app.use('/api', apiLimiter);

// Root Welcome Endpoint
app.get('/', async (req, res) => {
  let dbStatus = 'Disconnected';
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'Database successfully connected to MySQL 8 (muskancollection)';
  } catch (err) {
    dbStatus = `Database connection error: ${err.message}`;
  }

  return sendSuccess(res, {
    message: 'MUSKAN COLLECTION Backend API is running',
    data: {
      status: 'UP',
      database: dbStatus,
      health: '/api/health',
      docs: 'Luxury Indian ethnic & bridal boutique REST API',
      time: new Date().toISOString(),
    },
  });
});

// Comprehensive Health Check endpoint
app.get('/api/health', async (req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    const productCount = await prisma.product.count();
    const categoryCount = await prisma.category.count();

    return sendSuccess(res, {
      message: 'MUSKAN COLLECTION API is fully operational',
      data: {
        status: 'UP',
        database: 'Database successfully connected to MySQL 8 (muskancollection)',
        seedCounts: {
          products: productCount,
          categories: categoryCount,
        },
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        environment: process.env.NODE_ENV || 'development',
      },
    });
  } catch (error) {
    next(error);
  }
});

// Static uploads & store assets (invoice logo / authorised signatory image)
app.use('/uploads', express.static(path.resolve(__dirname, '../../frontend/public/uploads')));
app.use('/store-assets', express.static(path.resolve(__dirname, '../assets/store')));
app.use('/api/store-assets', express.static(path.resolve(__dirname, '../assets/store')));

// Mount Main API Router
app.use('/api', apiRoutes);

// 404 Handler
app.use(notFoundHandler);

// Centralized Error Handler
app.use(errorHandler);

// Server bootstrap with explicit database connection verification
export const startServer = async () => {
  try {
    await prisma.$connect();
    console.log('✓ [Database] Database successfully connected to MySQL 8 (muskancollection)');
  } catch (dbError) {
    console.error('✗ [Database Error] Could not connect to MySQL database:', dbError.message);
  }

  const httpServer = http.createServer(app);
  initSocketServer(httpServer, ALLOWED_ORIGINS);

  const server = httpServer.listen(PORT, () => {
    console.log(`✓ [Backend] MUSKAN COLLECTION server active at http://localhost:${PORT}`);
    getOrInitStoreSettings().catch(() => {});
    if (process.env.RUN_WORKERS !== 'false') {
      startInvoiceRetryWorker();
      startTrackingScheduler();
      startNotificationScheduler();
      startMarketingWorker();
    }
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`✗ [Port Error] Port ${PORT} is already in use by another process.`);
      console.error(`  To free port ${PORT}, run: npx kill-port ${PORT}`);
    } else {
      console.error('✗ [Server Error]:', err.message);
    }
  });

  return server;
};

// Only listen if not running in a test suite
if (process.env.NODE_ENV !== 'test') {
  startServer();
}

export default app;
