import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ShopparrDatabase } from './db.js';
import { EventHub } from './events.js';
import { apiErrorHandler, apiNotFoundHandler } from './httpHelpers.js';
import { formatError, logger } from './logger.js';
import { createApiRouter } from './routes.js';

export { EventHub, ShopparrDatabase };

export interface CreateAppOptions {
  /** Serve the built client and the SPA fallback. Defaults to true. */
  serveStatic?: boolean;
  /** Folder that holds the built client. Defaults to the first `client/dist` found. */
  clientDist?: string;
  /** Live-sync hub for `GET /api/events`. Created automatically when omitted. */
  events?: EventHub;
}

function findClientDist(override?: string): { found?: string; searched: string[] } {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const searched = override
    ? [path.resolve(override)]
    : [
        // Running from source: server/src -> repo root.
        path.resolve(here, '../../client/dist'),
        // Running compiled: server/dist/server/src -> repo root.
        path.resolve(here, '../../../../client/dist'),
        path.resolve(process.cwd(), 'client/dist'),
        path.resolve(process.cwd(), '../client/dist'),
      ];
  return { found: searched.find((p) => fs.existsSync(path.join(p, 'index.html'))), searched };
}

/** Builds the Express app without listening, so tests can drive it directly. */
export function createApp(db: ShopparrDatabase, options?: CreateAppOptions) {
  const app = express();
  app.disable('x-powered-by');

  // One log line per request. Health checks stay quiet unless LOG_LEVEL=debug.
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      const cleanPath = (req.originalUrl || req.url).split('?')[0];
      const status = res.statusCode;
      const meta = {
        status,
        durationMs: Date.now() - startedAt,
        ip: req.ip || req.socket.remoteAddress || 'unknown',
        host: req.get('host') || 'unknown',
      };
      if ((cleanPath === '/api/health' || cleanPath === '/api/events') && status < 400) {
        logger.debug('http', `${req.method} ${cleanPath}`, meta);
        return;
      }
      const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
      logger[level]('http', `${req.method} ${cleanPath}`, meta);
    });
    next();
  });

  app.use(express.json({ limit: '100kb' }));

  const events = options?.events ?? new EventHub();
  app.locals.events = events;

  app.use('/api', createApiRouter(db, events));
  app.use('/api', apiNotFoundHandler);

  const shouldServeStatic = options?.serveStatic ?? true;
  if (shouldServeStatic) {
    const { found, searched } = findClientDist(options?.clientDist);
    if (found) {
      logger.info('server', 'Serving compiled frontend assets', { path: found });
      app.use(express.static(found));
      // Client routes such as /items only exist in the browser, so any other
      // GET gets the app shell and the client router takes over.
      app.get('*', (_req, res) => {
        res.sendFile(path.join(found, 'index.html'));
      });
    } else {
      logger.warn('server', 'Compiled frontend bundle not found; API-only mode', {
        searched: searched.join(', '),
      });
    }
  }

  app.use(apiErrorHandler);

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const port = Number(process.env.PORT || 4322);
  const db = new ShopparrDatabase();
  const events = new EventHub();
  const app = createApp(db, { events });
  const server = app.listen(port, '0.0.0.0', () => {
    logger.info('server', 'Shopparr HTTP server listening', {
      url: `http://0.0.0.0:${port}`,
      port,
      nodeEnv: process.env.NODE_ENV || 'development',
      dataDir: process.env.DATA_DIR || path.resolve(process.cwd(), 'data'),
      logLevel: process.env.LOG_LEVEL || 'info',
    });
  });

  server.on('error', (err) => {
    logger.error('server', 'HTTP server error', { port, error: formatError(err) });
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('server', 'Shutting down server', { signal });
    events.close();
    server.closeIdleConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      db.close();
    } catch {
      // Ignore close errors during shutdown
    }
    logger.info('server', 'Server closed cleanly');
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}
