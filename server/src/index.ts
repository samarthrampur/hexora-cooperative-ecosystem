import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import prisma from './prisma/client';
import { seedDatabase } from './prisma/seed';

import authRoutes from './routes/auth.routes';
import lmsRoutes from './routes/lms.routes';
import erpRoutes from './routes/erp.routes';
import erpFoundationRoutes from './routes/erpFoundation.routes';
import erpFinanceRoutes from './routes/erpFinance.routes';
import erpInventoryRoutes from './routes/erpInventory.routes';
import erpProcurementRoutes from './routes/erpProcurement.routes';
import erpSalesRoutes from './routes/erpSales.routes';
import erpSupplyChainRoutes from './routes/erpSupplyChain.routes';
import employmentRoutes from './routes/employment.routes';
import aiRoutes from './routes/ai.routes';
import hardwareRoutes from './routes/hardware.routes';
import notificationRoutes from './routes/notification.routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Configured origins for cloud deployment (Vercel, Netlify, Render, Railway, AWS, local)
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
  ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map((s) => s.trim()) : []),
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map((s) => s.trim()) : []),
  ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()) : []),
];

// Production-ready CORS middleware
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser requests (e.g. mobile clients, IoT hardware terminals, cURL)
      if (!origin) return callback(null, true);

      // Check explicit allowed origins or wildcard
      if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Automatically allow Vercel, Netlify, Render, and Cloudflare Pages deployments
      if (
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.netlify.app') ||
        origin.endsWith('.onrender.com') ||
        origin.endsWith('.pages.dev')
      ) {
        return callback(null, true);
      }

      // If in development or no specific CLIENT_URL constraint is set, permit origin
      if (process.env.NODE_ENV !== 'production' || !process.env.CLIENT_URL) {
        return callback(null, true);
      }

      callback(new Error(`CORS policy: Origin ${origin} not allowed.`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'X-Cooperative-Id'],
    exposedHeaders: ['Content-Disposition'],
  })
);

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Static uploads serving
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Mount API Routes
app.use('/api/auth', authRoutes);
app.use('/api/lms', lmsRoutes);
app.use('/api/erp/foundation', erpFoundationRoutes);
app.use('/api/erp/finance', erpFinanceRoutes);
app.use('/api/erp/inventory', erpInventoryRoutes);
app.use('/api/erp/procurement', erpProcurementRoutes);
app.use('/api/erp/sales', erpSalesRoutes);
app.use('/api/erp/supply-chain', erpSupplyChainRoutes);
app.use('/api/erp', erpRoutes);
app.use('/api/employment', employmentRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/hardware', hardwareRoutes);
app.use('/api/notifications', notificationRoutes);

// System Health Check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'HEALTHY',
    system: 'HEXORA Unified Cooperative Ecosystem',
    problemStatement: 'SIH26087',
    timestamp: new Date().toISOString(),
  });
});

// Centralized Error Handler (sanitizes 5xx messages in production)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled Application Error:', err?.message || err);
  const status = err?.status || 500;
  const safeMessage =
    process.env.NODE_ENV === 'production' && status >= 500
      ? 'An unexpected internal server error occurred.'
      : err?.message || 'An unexpected internal server error occurred.';
  res.status(status).json({ error: safeMessage });
});

// Development-only optional auto-seed (disabled in production startup)
const autoSeedIfNeeded = async () => {
  if (process.env.NODE_ENV === 'production' || process.env.AUTO_SEED_ON_STARTUP !== 'true') {
    return;
  }
  try {
    const userCount = await prisma.user.count();
    if (userCount === 0) {
      console.log('🌱 Fresh development database detected. Auto-seeding demo ecosystem...');
      await seedDatabase();
    }
  } catch (err: any) {
    console.warn('Database auto-seed check notice:', err.message);
  }
};

app.listen(PORT, async () => {
  console.log(`🚀 HEXORA Unified Backend Server active on port ${PORT}`);
  console.log(`📡 Ready for LMS, ERP, Employment, AI, and Hardware Device requests.`);
  await autoSeedIfNeeded();
});
