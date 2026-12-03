import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import zlib from 'zlib';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import { connectDB } from './config/db.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import { createRateLimiter } from './middleware/rateLimitMiddleware.js';
import { verifyEmailService } from './utils/emailService.js';
import { startAuditRetentionScheduler } from './utils/auditRetentionJob.js';

import authRoutes from './features/auth/authRoutes.js';
import eventRoutes from './features/events/eventRoutes.js';
import registrationRoutes from './features/registrations/registrationRoutes.js';
import paymentRoutes from './features/payments/paymentRoutes.js';
import teamRoutes from './features/team/teamRoutes.js';
import galleryRoutes from './features/gallery/galleryRoutes.js';
import contactRoutes from './features/contact/contactRoutes.js';
import contentRoutes from './features/content/contentRoutes.js';
import adminRoutes from './features/admin/adminRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production';
const app = express();

// Trust reverse proxy headers (Render, Railway, Nginx, Cloudflare) for HTTPS cookies & client IP
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Essential security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
  if (isProduction && (req.secure || req.headers['x-forwarded-proto'] === 'https')) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// CORS Configuration (Strips accidental trailing slashes so Vercel/custom origins match reliably)
const normalizeOrigin = (url) => String(url || '').trim().replace(/\/+$/, '');
const configuredOrigins = [
  process.env.CLIENT_URL,
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : []),
  ...(!isProduction ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : []),
]
  .map(normalizeOrigin)
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      const cleanOrigin = normalizeOrigin(origin);
      if (!origin || configuredOrigins.includes(cleanOrigin) || !isProduction) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS policy.`));
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

// Lightweight gzip compression for JSON payloads > 1 KB (preserves binary/CSV responses cleanly)
app.use((req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (req.method === 'HEAD' || !/\bgzip\b/i.test(acceptEncoding)) {
    return next();
  }

  const origJson = res.json.bind(res);
  res.json = (body) => {
    if (res.headersSent || res.getHeader('Content-Encoding')) {
      return origJson(body);
    }
    let rawJson;
    try {
      rawJson = JSON.stringify(body);
    } catch {
      return origJson(body);
    }
    if (!rawJson || Buffer.byteLength(rawJson, 'utf8') < 1024) {
      return origJson(body);
    }

    const rawBuf = Buffer.from(rawJson, 'utf8');
    zlib.gzip(rawBuf, (err, gzBuf) => {
      if (err || !gzBuf || gzBuf.length >= rawBuf.length || res.headersSent) {
        return origJson(body);
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', gzBuf.length);
      return res.end(gzBuf);
    });
    return res;
  };
  return next();
});

// Safe HTTP cache headers: never cache auth/admin/payment/registration endpoints publicly
const noStoreApi = (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
};
const privateRevalidateApi = (req, res, next) => {
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'private, no-cache');
  }
  next();
};

// Enable Morgan HTTP request logging only in local development (disabled in production)
if (!isProduction && process.env.NODE_ENV !== 'test') {
  try {
    const { default: morgan } = await import('morgan');
    app.use(morgan('dev'));
  } catch {
    // Morgan is a devDependency; skip cleanly if omitted
  }
}

// Static folders for local media fallback
const rootUploadsPath = path.resolve(__dirname, '../uploads');
const backendUploadsPath = path.resolve(__dirname, 'uploads');
const assetsPath = path.resolve(__dirname, '../assets');

[
  rootUploadsPath,
  backendUploadsPath,
  path.join(rootUploadsPath, 'public/branding'),
  path.join(rootUploadsPath, 'public/team'),
  path.join(rootUploadsPath, 'public/media'),
  path.join(rootUploadsPath, 'public/posters'),
  path.join(rootUploadsPath, 'public/payments'),
  path.join(backendUploadsPath, 'public/branding'),
  path.join(backendUploadsPath, 'public/team'),
  path.join(backendUploadsPath, 'public/media'),
  path.join(backendUploadsPath, 'public/posters'),
  path.join(backendUploadsPath, 'public/payments'),
].forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

app.use('/uploads', express.static(rootUploadsPath, { maxAge: isProduction ? '7d' : 0 }));
app.use('/uploads', express.static(backendUploadsPath, { maxAge: isProduction ? '7d' : 0 }));
app.use('/assets', express.static(assetsPath, { maxAge: isProduction ? '30d' : 0 }));

// Rate limiters on abuse-sensitive endpoints in non-test environments
const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many login attempts. Please wait 15 minutes before trying again.',
});
const publicSubmitLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: 'Too many submissions from your network. Please wait a few minutes and try again.',
});

// Health Check (Reports live API + MongoDB readiness for uptime monitors)
app.get('/health', (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(200).json({
    status: dbReady ? 'healthy' : 'degraded',
    database: dbReady ? 'connected' : 'disconnected',
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    service: 'ACES KBTCOE Backend API',
    version: '1.0.0',
  });
});

// Mount Feature API Routes
app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth', noStoreApi, authRoutes);
app.use('/api/v1/events', privateRevalidateApi, eventRoutes);
app.use('/api/v1/registrations', noStoreApi, publicSubmitLimiter, registrationRoutes);
app.use('/api/v1/payments', noStoreApi, paymentRoutes);
app.use('/api/v1/team', privateRevalidateApi, teamRoutes);
app.use('/api/v1/gallery', privateRevalidateApi, galleryRoutes);
app.use('/api/v1/contact', noStoreApi, publicSubmitLimiter, contactRoutes);
app.use('/api/v1/content', privateRevalidateApi, contentRoutes);
app.use('/api/v1/admin', noStoreApi, adminRoutes);

// Optional Single-Server Production Frontend Serving (when SERVE_FRONTEND=true & frontend/dist built)
const frontendDistPath = path.resolve(__dirname, '../frontend/dist');
if (process.env.SERVE_FRONTEND === 'true' && fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath, { maxAge: '7d' }));
  app.use((req, res, next) => {
    if (
      req.method !== 'GET' ||
      req.path.startsWith('/api/') ||
      req.path.startsWith('/uploads/') ||
      req.path === '/health'
    ) {
      return next();
    }
    return res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.status(200).json({
      service: 'ACES KBTCOE Backend API',
      status: 'running',
      health: '/health',
      environment: process.env.NODE_ENV || 'development',
    });
  });
}

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

function checkProductionSecurityWarnings() {
  if (!isProduction) return;
  const secret = process.env.ACCESS_TOKEN_SECRET || '';
  if (!secret || secret.includes('aces_super_secret') || secret.length < 32) {
    console.warn(
      '⚠️ [SECURITY WARNING] ACCESS_TOKEN_SECRET is missing or uses a weak/default secret in production! Set a strong 64-char random secret.'
    );
  }
  if (!process.env.CLOUDINARY_CLOUD_NAME) {
    console.warn(
      '⚠️ [STORAGE NOTICE] Cloudinary is not configured. Local disk uploads/ may not persist across ephemeral cloud container restarts.'
    );
  }
}

export const startServer = async () => {
  try {
    await connectDB();
    checkProductionSecurityWarnings();
    startAuditRetentionScheduler();
    const server = app.listen(PORT, () => {
      console.log(`[ACES Server] Running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
      if (!isProduction && process.env.NODE_ENV !== 'test') {
        console.log('[ACES Server] Morgan HTTP request logging active (dev format)');
      }
      // Warm SMTP availability check asynchronously after HTTP server opens so cold boots never block visitors
      verifyEmailService().catch(() => {});
    });

    const shutdown = async (signal) => {
      console.log(`\n[ACES Server] Received ${signal}. Closing HTTP server cleanly...`);
      server.close(async () => {
        try {
          await mongoose.disconnect();
          console.log('[ACES Server] MongoDB connection closed.');
        } finally {
          process.exit(0);
        }
      });
    };

    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));

    return server;
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
};

if (process.env.NODE_ENV !== 'test' && !process.argv[1]?.includes('test')) {
  process.on('unhandledRejection', (err) => {
    console.error('[Unhandled Rejection]:', err);
  });
  startServer();
}

export default app;
