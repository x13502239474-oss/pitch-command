import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import { prisma } from './database/prisma.js';
import { registerApiRoutes } from './api/routes.js';
import { MatchSessionManager } from './match-engine/session-manager.js';
import { syncPremierLeagueRealData } from './data-providers/sync-service.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

export async function buildServer() {
  const app = Fastify({
    logger: true,
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  await app.register(jwt, {
    secret: process.env.JWT_SECRET || 'pitch-command-dev-secret',
  });

  await app.register(websocket);

  const matchManager = new MatchSessionManager(prisma);
  await registerApiRoutes(app, matchManager);

  // In production / single-container mode, serve built PWA from apps/web/dist
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDistDir)) {
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/ws/')) {
        return reply.status(404).send({ error: 'Not Found' });
      }
      const cleanPath = req.url.split('?')[0].replace(/^\/+/, '');
      const candidate = path.resolve(webDistDir, cleanPath);
      if (cleanPath && candidate.startsWith(webDistDir) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        reply.type(MIME_TYPES[ext] ?? 'application/octet-stream');
        return reply.send(fs.readFileSync(candidate));
      }
      const indexHtml = path.join(webDistDir, 'index.html');
      reply.type('text/html; charset=utf-8');
      return reply.send(fs.readFileSync(indexHtml));
    });
  }

  return app;
}

const isMain = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isMain) {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST || '0.0.0.0';
  buildServer()
    .then(async (app) => {
      await app.listen({ port, host });
      console.log(`[PitchCommand Server] Running at http://${host}:${port}`);
      // Auto-sync EPL 20 clubs on fresh production database if empty
      const clubCount = await prisma.realClub.count().catch(() => 0);
      if (clubCount === 0) {
        const provider = process.env.FOOTBALL_DATA_ORG_KEY ? 'football-data' : 'local-snapshot';
        console.log(`[PitchCommand Server] Empty real data layer detected; auto-syncing (${provider})...`);
        syncPremierLeagueRealData(prisma, provider)
          .then((r) => console.log('[PitchCommand Server] Auto-sync complete:', r))
          .catch((err) => console.error('[PitchCommand Server] Auto-sync failed:', err));
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
