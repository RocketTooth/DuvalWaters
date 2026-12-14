/**
 * DuvalWaters Security Middleware & Sanitization Utilities (v1.4)
 * Configures strict self-hosted Helmet CSP, CORS allowlist, API rate limiting,
 * and input/HTML escaping.
 */
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

export const CSP_DIRECTIVES = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'],
  imgSrc: [
    "'self'",
    'data:',
    'blob:',
    'https://server.arcgisonline.com',
    'https://*.tile.openstreetmap.org',
  ],
  connectSrc: ["'self'"],
  manifestSrc: ["'self'"],
  workerSrc: ["'self'"],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  frameAncestors: ["'none'"],
  upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
};

export const CSP_ALLOWLIST_HOSTS = [
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'server.arcgisonline.com',
  '*.tile.openstreetmap.org',
];

const VALID_NOAA_STATIONS = new Set(['8720218', '8720219', '8720226', '8720357']);

export function sanitizeStationId(raw, fallback = '8720218') {
  const cleaned = String(raw || fallback).replace(/[^0-9]/g, '');
  return VALID_NOAA_STATIONS.has(cleaned) ? cleaned : fallback;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

export function applySecurityMiddleware(app, { port }) {
  app.disable('x-powered-by');

  app.use(helmet({
    contentSecurityPolicy: {
      directives: CSP_DIRECTIVES,
    },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  }));

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=(), payment=()');
    next();
  });

  const allowedOrigins = new Set(
    String(process.env.ALLOWED_ORIGIN || `http://localhost:${port},http://127.0.0.1:${port}`)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (process.env.RENDER_EXTERNAL_URL) {
    allowedOrigins.add(process.env.RENDER_EXTERNAL_URL.trim());
  }
  allowedOrigins.add(`http://localhost:${port}`);
  allowedOrigins.add(`http://127.0.0.1:${port}`);

  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    methods: ['GET', 'HEAD', 'OPTIONS'],
  }));

  app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests to DuvalWaters API. Please try again shortly.' },
  }));
}
