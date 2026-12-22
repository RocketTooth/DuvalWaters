/**
 * DuvalWaters Security Middleware & Sanitization Utilities (v1.5.0)
 * Configures strict self-hosted Helmet CSP, CORS allowlist, API rate limiting
 * with health-probe exemptions (DEC-01) and composite session/device keying (DEC-03),
 * and input/HTML escaping.
 */
import crypto from 'node:crypto';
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

/**
 * Decouples rate-limit buckets from shared Render/NAT/CGNAT proxy IPs
 * by preferring a stable session, device, or hashed bearer token key,
 * falling back to req.ip only when no client identity header is present.
 */
export function buildCompositeRateLimitKey(req) {
  const auth = req.headers['authorization'];
  const sessionId = req.headers['x-session-id'];
  const deviceId = req.headers['x-device-id'];

  if (typeof auth === 'string' && auth.startsWith('Bearer ') && auth.length > 7) {
    const tokenHash = crypto.createHash('sha256').update(auth.slice(7)).digest('hex').slice(0, 16);
    return `tok:${tokenHash}`;
  }
  if (typeof sessionId === 'string' && sessionId.trim()) {
    return `sid:${sessionId.trim().slice(0, 64)}`;
  }
  if (typeof deviceId === 'string' && deviceId.trim()) {
    return `dev:${deviceId.trim().slice(0, 64)}`;
  }
  return `ip:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
}

/**
 * Exempts uptime/health probes (GET & HEAD) so Render/UptimeRobot probes
 * never consume quota or trigger false-positive HTTP 429 alerts.
 */
export function isHealthProbe(req) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;

  const reqPath = String(req.path || '').toLowerCase();
  const originalPath = String(req.originalUrl || '').split('?')[0].toLowerCase();
  return (
    reqPath === '/health' ||
    reqPath === '/healthz' ||
    originalPath === '/api/health' ||
    originalPath === '/health' ||
    originalPath === '/healthz'
  );
}

export function applySecurityMiddleware(
  app,
  { port, rateLimitStore = undefined, ipRateLimitStore = undefined }
) {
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

  const isProd = process.env.NODE_ENV === 'production';
  const defaultOrigins = isProd ? '' : `http://localhost:${port},http://127.0.0.1:${port}`;
  const allowedOrigins = new Set(
    String(process.env.ALLOWED_ORIGIN || defaultOrigins)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (process.env.RENDER_EXTERNAL_URL) {
    allowedOrigins.add(process.env.RENDER_EXTERNAL_URL.trim());
  }
  if (!isProd) {
    allowedOrigins.add(`http://localhost:${port}`);
    allowedOrigins.add(`http://127.0.0.1:${port}`);
  }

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

  const primaryMax = Number(process.env.RATE_LIMIT_MAX || 180);
  const ipCeilingMax = Number(process.env.RATE_LIMIT_IP_MAX || primaryMax * 3);
  const rateLimit429Handler = (_req, res) => {
    res.setHeader('Retry-After', '60');
    res.status(429).json({
      error: 'Too many requests to DuvalWaters API. Please try again shortly.',
      retryAfterSeconds: 60,
    });
  };

  // Primary composite-keyed limiter (Bearer SHA-256 -> x-session-id -> x-device-id -> req.ip)
  app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: primaryMax,
    standardHeaders: true,
    legacyHeaders: false,
    // Optional external store (e.g., RedisStore) for multi-instance/restart persistence
    ...(rateLimitStore ? { store: rateLimitStore } : {}),
    skip: isHealthProbe,
    keyGenerator: buildCompositeRateLimitKey,
    handler: rateLimit429Handler,
  }));

  // Secondary IP-based ceiling prevents bypassing quota by rotating x-session-id / x-device-id headers
  app.use('/api/', rateLimit({
    windowMs: 15 * 60 * 1000,
    max: ipCeilingMax,
    standardHeaders: false,
    legacyHeaders: false,
    ...(ipRateLimitStore ? { store: ipRateLimitStore } : {}),
    skip: isHealthProbe,
    keyGenerator: (req) => `ip-ceil:${req.ip || req.socket?.remoteAddress || 'unknown'}`,
    handler: rateLimit429Handler,
  }));
}
