import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import express from 'express';
import { Server } from 'socket.io';
import { RoomManager } from './rooms/RoomManager.js';
import { registerSocketHandlers } from './networking/SocketHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const NODE_ENV = process.env.NODE_ENV || 'production';

// Support CLIENT_ORIGIN (primary) and CORS_ORIGINS (legacy), comma-separated
const rawOrigins = process.env.CLIENT_ORIGIN || process.env.CORS_ORIGINS || '';
const configuredOrigins = rawOrigins
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowVercelPreviews = process.env.ALLOW_VERCEL_PREVIEWS === 'true';
const vercelPreviewRe = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i;

function isOriginAllowed(origin) {
  if (!origin) return true; // curl, server health checks, same-origin
  const normalized = origin.replace(/\/+$/, '');
  if (configuredOrigins.length === 0) {
    // Allow when no explicit origin is configured (local dev / initial smoke test)
    return true;
  }
  if (configuredOrigins.includes(normalized)) return true;
  if (allowVercelPreviews && vercelPreviewRe.test(normalized)) return true;
  return false;
}

const corsOriginFn = (origin, callback) => {
  if (isOriginAllowed(origin)) {
    callback(null, true);
  } else {
    callback(new Error(`Origin not allowed by CORS: ${origin}`));
  }
};

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Lightweight CORS headers for HTTP health checks across Vercel -> Backend
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOriginFn,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingInterval: 10000,
  pingTimeout: 12000,
  maxHttpBufferSize: 1e5, // 100KB safety cap against payload abuse
});

const roomManager = new RoomManager(io);
registerSocketHandlers(io, roomManager);

function healthPayload() {
  const uptime = Math.round(process.uptime());
  return {
    status: 'ok',
    ok: true,
    game: 'DooDoo FPS',
    commit: process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || null,
    uptime,
    uptimeSec: uptime,
    ...roomManager.stats(),
  };
}

// Primary readiness/uptime endpoint for Render, Railway, Fly.io & monitoring
app.get('/health', (_req, res) => {
  res.status(200).json(healthPayload());
});

// Secondary API alias preserved for backward compatibility
app.get('/api/health', (_req, res) => {
  res.status(200).json(healthPayload());
});

// Serve built frontend when deployed as a single server (local/VPS),
// or return JSON status when deployed as a dedicated backend-only container.
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, {
    maxAge: '1h',
    etag: true,
    index: 'index.html',
  }));
  // Express 5 wildcard fallback for SPA
  app.get(/.*/, (req, res, next) => {
    if (
      req.path === '/health' ||
      req.path.startsWith('/socket.io') ||
      req.path.startsWith('/api')
    ) {
      return next();
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.status(200).json({
      service: 'doodoo-fps-backend',
      status: 'ok',
      health: '/health',
      websocket: 'socket.io',
    });
  });
}

server.listen(PORT, HOST, () => {
  const originInfo = configuredOrigins.length > 0 ? configuredOrigins.join(', ') : '* (open — set CLIENT_ORIGIN to restrict)';
  console.log(`[DooDoo] Server listening on ${HOST}:${PORT} (env: ${NODE_ENV}, origins: ${originInfo})`);
});

function shutdown() {
  console.log('\n[DooDoo] Shutting down server...');
  roomManager.dispose();
  io.close(() => {
    server.close(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 2000);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
