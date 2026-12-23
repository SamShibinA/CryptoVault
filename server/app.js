import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import fileRoutes from './routes/fileRoutes.js';
import accessRoutes from './routes/accessRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';

const app = express();

// Trust reverse proxy headers (required on Render for accurate rate limiting & protocol)
app.set('trust proxy', 1);

// Security HTTP headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Strict environment-aware CORS configuration
const normalizeOrigin = (url = '') => url.trim().replace(/\/+$/, '');
const configuredOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

const isProduction = process.env.NODE_ENV === 'production';
const DEV_ALLOWED_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

if (isProduction && configuredOrigins.length === 0) {
  console.warn(
    'Warning: CLIENT_URL is not configured in production. Browser cross-origin requests will be rejected.'
  );
}

const allowedOrigins = new Set(
  isProduction ? configuredOrigins : [...DEV_ALLOWED_ORIGINS, ...configuredOrigins]
);

const corsOptions = {
  origin(origin, callback) {
    // Allow non-browser requests without an Origin header (health checks, CLI, server-to-server)
    if (!origin) {
      return callback(null, true);
    }
    if (allowedOrigins.has(normalizeOrigin(origin))) {
      return callback(null, true);
    }
    const corsError = new Error(`CORS origin not allowed: ${origin}`);
    corsError.status = 403;
    return callback(corsError);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  exposedHeaders: [
    'Content-Disposition',
    'Content-Type',
    'Content-Length',
    'X-File-Version',
    'X-File-Updated-At',
  ],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many requests from this IP. Please try again later.',
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  },
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);

// Body parsers with explicit limits
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Health check endpoint
app.get('/api/health', (req, res) => {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  res.status(200).json({
    status: 'ok',
    service: 'CryptoVault API',
    database: dbStates[mongoose.connection.readyState] || 'unknown',
    environment: process.env.NODE_ENV || 'development',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// Ensure database is connected before handling DB-backed routes
const ensureDbConnected = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      status: 'error',
      message: 'Database is not connected. Please configure MONGODB_URI in server/.env.',
    });
  }
  return next();
};

app.use('/api/auth', ensureDbConnected, authRoutes);
app.use('/api/dashboard', ensureDbConnected, dashboardRoutes);
app.use('/api/files', ensureDbConnected, fileRoutes);
app.use('/api/access', ensureDbConnected, accessRoutes);
app.use('/api/audit', ensureDbConnected, auditRoutes);
app.use('/api/settings', ensureDbConnected, settingsRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global error handler
app.use((err, req, res, _next) => {
  const statusCode = err.status || 500;
  if (statusCode >= 500) {
    console.error(err.stack);
  }
  const message =
    statusCode >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal Server Error'
      : err.message || 'Internal Server Error';

  res.status(statusCode).json({
    status: 'error',
    message,
  });
});

export default app;
