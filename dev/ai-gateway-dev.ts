import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import type { handleAiRequest as HandleAiRequest } from '../netlify/lib/gateway.ts';
import type { handleNotifyRequest as HandleNotifyRequest } from '../netlify/lib/push.ts';
import type { handleReportRequest as HandleReportRequest } from '../netlify/lib/report.ts';
import type { handleStationRequest as HandleStationRequest } from '../netlify/lib/station.ts';

/**
 * Reads only the project's own .env files. Machine-wide environment
 * variables are deliberately ignored so a key exported for some other tool is
 * never picked up by accident: cloud AI in development is strictly opt-in.
 */
function readProjectEnv(root: string, mode: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const file of ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`]) {
    const path = resolve(root, file);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (!match || line.trimStart().startsWith('#')) continue;
      const [, key, raw = ''] = match;
      if (key) env[key] = raw.replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return env;
}

/** Turns a Node request into a Fetch API request, streaming any body. */
function toFetchRequest(req: IncomingMessage, fallbackPath: string): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(', '));
  }
  const method = req.method ?? 'GET';
  const init: RequestInit & { duplex?: 'half' } = { method, headers };
  if (method !== 'GET' && method !== 'HEAD') {
    init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
    init.duplex = 'half';
  }
  const url = new URL((req as IncomingMessage & { originalUrl?: string }).originalUrl ?? fallbackPath, `http://${req.headers.host ?? 'localhost'}`);
  return new Request(url, init);
}

/**
 * Serves `/api/ai` during `npm run dev` by running the exact same gateway
 * module that Netlify deploys, so the AI flow can be exercised locally with
 * keys from `.env.local` and without any extra tooling.
 */
export function aiGatewayDev(): Plugin {
  return {
    name: 'halcyon:ai-gateway-dev',
    apply: 'serve',
    configureServer(server) {
      const env = { ...readProjectEnv(server.config.root, server.config.mode), HALCYON_LOCAL_DEV: 'true' };

      server.middlewares.use('/api/station', async (req, res) => {
        try {
          const { handleStationRequest } = (await server.ssrLoadModule('/netlify/lib/station.ts')) as { handleStationRequest: typeof HandleStationRequest };
          const url = new URL(req.originalUrl ?? '/api/station', `http://${req.headers.host ?? 'localhost'}`);
          const response = await handleStationRequest(new Request(url, { method: req.method ?? 'GET' }), { env });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        } catch (error) {
          server.config.logger.error(`[station-dev] ${error instanceof Error ? error.message : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });

      // Alerts in development keep subscriptions in memory; pushes go out only with VAPID keys in .env.local.
      server.middlewares.use('/api/notify', async (req, res) => {
        try {
          const { handleNotifyRequest } = (await server.ssrLoadModule('/netlify/lib/push.ts')) as { handleNotifyRequest: typeof HandleNotifyRequest };
          const response = await handleNotifyRequest(toFetchRequest(req, '/api/notify'), { env });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        } catch (error) {
          server.config.logger.error(`[notify-dev] ${error instanceof Error ? error.message : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });

      // Issue reports in development send real email when SMTP_USER and SMTP_PASS are in .env.local.
      server.middlewares.use('/api/report', async (req, res) => {
        try {
          const { handleReportRequest } = (await server.ssrLoadModule('/netlify/lib/report.ts')) as { handleReportRequest: typeof HandleReportRequest };
          const response = await handleReportRequest(toFetchRequest(req, '/api/report'), { env });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        } catch (error) {
          server.config.logger.error(`[report-dev] ${error instanceof Error ? error.message : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });

      server.middlewares.use('/api/ai', async (req, res) => {
        try {
          const { handleAiRequest } = (await server.ssrLoadModule('/netlify/lib/gateway.ts')) as { handleAiRequest: typeof HandleAiRequest };

          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') headers.set(key, value);
            else if (Array.isArray(value)) headers.set(key, value.join(', '));
          }

          const method = req.method ?? 'GET';
          const init: RequestInit & { duplex?: 'half' } = { method, headers };
          if (method !== 'GET' && method !== 'HEAD') {
            init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
            init.duplex = 'half';
          }

          const url = new URL(req.originalUrl ?? '/api/ai', `http://${req.headers.host ?? 'localhost'}`);
          const response = await handleAiRequest(new Request(url, init), { env, clientIp: req.socket.remoteAddress });

          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          if (response.body) {
            for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) res.write(chunk);
          }
          res.end();
        } catch (error) {
          server.config.logger.error(`[ai-gateway-dev] ${error instanceof Error ? error.message : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });
    },
  };
}
