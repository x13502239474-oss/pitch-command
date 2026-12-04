import 'dotenv/config';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import websocket from '@fastify/websocket';
import { prisma } from './database/prisma.js';
import { registerApiRoutes } from './api/routes.js';
import { MatchSessionManager } from './match-engine/session-manager.js';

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

  return app;
}

const isMain = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isMain) {
  const port = Number(process.env.PORT || 4000);
  const host = process.env.HOST || '0.0.0.0';
  buildServer()
    .then((app) => app.listen({ port, host }))
    .then(() => {
      console.log(`[PitchCommand Server] Running at http://${host}:${port}`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
