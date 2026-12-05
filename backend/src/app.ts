import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { prisma } from './lib/prisma';
import { errorHandler } from './lib/http';
import { authRouter, authenticate } from './auth/auth';
import { mastersRouter } from './modules/masters';
import { salesRouter } from './modules/sales';
import { operationsRouter } from './modules/operations';
import { systemRouter } from './modules/system';
import { documentsRouter } from './modules/documents';
import { stockOpsRouter } from './modules/stockOps';
import { accountingRouter } from './modules/accounting';
import { phase4Router } from './modules/phase4';
import { moduleGate, modulesRouter } from './modules/moduleGate';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)),
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', db: 'ok', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'unreachable' });
    }
  });

  app.use('/api/auth', authRouter);
  // Everything below requires a signed-in user.
  app.use('/api', authenticate, modulesRouter, moduleGate, mastersRouter, salesRouter, operationsRouter, systemRouter, documentsRouter, stockOpsRouter, accountingRouter, phase4Router);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));
  app.use(errorHandler);
  return app;
}
