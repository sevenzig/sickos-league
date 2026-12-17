import * as Sentry from '@sentry/node';
import express from 'express';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { migrate } from './db.js';
import { attachUser, authRouter } from './auth.js';
import { rpcRouter } from './rpc.js';
import { tablesRouter } from './tables.js';
import { photosRouter, PHOTOS_DIR } from './photos.js';
import { leagueJoinRouter } from './leagueJoin.js';
import { invitesRouter } from './invites.js';
import { startEmailWorkers } from './email.js';
import { startGroupMeWorkers } from './groupme.js';
import { leagueGroupmeRouter } from './leagueGroupme.js';
import { groupmeCallbackRouter } from './groupmeCallback.js';
import { groupmeLinkRouter } from './groupmeLink.js';
import { startNflKickoffSync } from './nflKickoffs.js';
import { buildCorsMiddleware } from './corsConfig.js';
import { securityHeaders } from './securityHeaders.js';
import { assertGroupMeCallbackSecretConfigured } from './groupmeCallbackSecret.js';
import { adminRouter } from './adminNflSchedule.js';

const PORT = Number(process.env.PORT || 3001);
const GENERIC_500 = 'Internal server error';

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
  });
}

async function main() {
  assertGroupMeCallbackSecretConfigured();
  await migrate();

  const app = express();
  app.set('trust proxy', 1);
  app.use(buildCorsMiddleware());
  app.use(securityHeaders);
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(attachUser);

  const isProd = process.env.NODE_ENV === 'production';
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isProd ? 30 : 500,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Too many auth attempts, try again later' } },
  });
  const resetLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isProd ? 5 : 500,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Too many reset attempts, try again later' } },
  });
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: isProd ? 300 : 2000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { message: 'Rate limit exceeded' } },
  });

  app.get('/', (_req, res) => {
    res.json({
      ok: true,
      service: 'sickos-league-api',
      health: '/api/health',
      app: process.env.APP_BASE_URL || 'http://localhost:5173',
    });
  });
  app.get('/favicon.ico', (_req, res) => res.status(204).end());
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth/forgot-password', resetLimiter);
  app.use('/api/auth/reset-password', resetLimiter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/groupme', groupmeCallbackRouter);
  app.use('/api', apiLimiter);
  app.use('/api/rpc', rpcRouter);
  app.use('/api/db', tablesRouter);
  app.use('/api/photos', photosRouter);
  app.use('/api/leagues', leagueJoinRouter);
  app.use('/api/leagues', leagueGroupmeRouter);
  app.use('/api/leagues', groupmeLinkRouter);
  app.use('/api/invites', invitesRouter);
  app.use('/api/admin', adminRouter);
  app.use('/photos', express.static(PHOTOS_DIR, { fallthrough: false }));

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Unhandled error:', err);
    if (process.env.SENTRY_DSN) {
      Sentry.captureException(err);
    }
    if (err.message === 'CORS not allowed') {
      res.status(403).json({ error: { message: 'Forbidden' } });
      return;
    }
    res.status(500).json({ error: { message: GENERIC_500 } });
  });

  startEmailWorkers();
  startGroupMeWorkers();
  startNflKickoffSync();
  app.listen(PORT, () => console.log(`API listening on :${PORT}`));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  if (process.env.SENTRY_DSN) {
    Sentry.captureException(err);
  }
  process.exit(1);
});