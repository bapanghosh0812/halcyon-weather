import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import type { handleAiRequest as HandleAiRequest } from '../netlify/lib/gateway.ts';
import type { handleNotifyRequest as HandleNotifyRequest } from '../netlify/lib/push.ts';
import type { handleReportRequest as HandleReportRequest } from '../netlify/lib/report.ts';
import type { handleStationRequest as HandleStationRequest } from '../netlify/lib/station.ts';
import type { handleRainRequest as HandleRainRequest } from '../netlify/lib/rain.ts';
import type { handleWeatherPage as HandleWeatherPage } from '../netlify/lib/weatherPages/handler.ts';
import { isPageLang } from '../shared/langs.ts';
import type * as UsageModule from '../netlify/lib/usage.ts';
import type * as DailyReportModule from '../netlify/lib/dailyReport.ts';
import type * as BlobsModule from '../netlify/lib/blobs.ts';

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
      const env: Record<string, string> = { ...readProjectEnv(server.config.root, server.config.mode), HALCYON_LOCAL_DEV: 'true' };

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

      // Weather and air quality pages (/weather…, /aqi…, /hi/weather…) and each language's front page (/hi), rendered by the same module Netlify runs.
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0] ?? '';
        const landing = /^\/[a-z]{2}$/i.test(path) && isPageLang(path.slice(1).toLowerCase()) && path.slice(1).toLowerCase() !== 'en';
        if (!landing && !/^\/(?:[a-z]{2}\/)?(?:weather|aqi)(?:\/|$)/i.test(path)) {
          next();
          return;
        }
        try {
          const { handleWeatherPage } = (await server.ssrLoadModule('/netlify/lib/weatherPages/handler.ts')) as { handleWeatherPage: typeof HandleWeatherPage };
          const url = new URL(req.originalUrl ?? path, `http://${req.headers.host ?? 'localhost'}`);
          const response = await handleWeatherPage(new Request(url), undefined, { waqi: env['WAQI_TOKEN'], cpcb: env['CPCB_API_KEY'] });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        } catch (error) {
          server.config.logger.error(`[weather-pages-dev] ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });

      server.middlewares.use('/api/rain', async (req, res) => {
        try {
          const { handleRainRequest } = (await server.ssrLoadModule('/netlify/lib/rain.ts')) as { handleRainRequest: typeof HandleRainRequest };
          const url = new URL(req.originalUrl ?? '/api/rain', `http://${req.headers.host ?? 'localhost'}`);
          const response = await handleRainRequest(new Request(url, { method: req.method ?? 'GET' }));
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        } catch (error) {
          server.config.logger.error(`[rain-dev] ${error instanceof Error ? error.message : String(error)}`);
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

      // Anonymous usage counts and crash reports, kept in memory while developing.
      for (const route of ['/api/pulse', '/api/crash'] as const) {
        server.middlewares.use(route, async (req, res) => {
          try {
            const usage = (await server.ssrLoadModule('/netlify/lib/usage.ts')) as typeof UsageModule;
            const handle = route === '/api/crash' ? usage.handleCrash : usage.handlePulse;
            const response = await handle(toFetchRequest(req, route), { env, ip: req.socket.remoteAddress ?? '' });
            res.statusCode = response.status;
            response.headers.forEach((value, key) => res.setHeader(key, value));
            res.end(await response.text());
          } catch (error) {
            server.config.logger.error(`[usage-dev] ${error instanceof Error ? error.message : String(error)}`);
            res.statusCode = 500;
            res.end();
          }
        });
      }

      // Development only: preview the morning report email (GET), or send it (POST) when SMTP is set.
      server.middlewares.use('/__dev/daily-report', async (req, res) => {
        try {
          const daily = (await server.ssrLoadModule('/netlify/lib/dailyReport.ts')) as typeof DailyReportModule;
          const usage = (await server.ssrLoadModule('/netlify/lib/usage.ts')) as typeof UsageModule;
          const now = Date.now();
          if (req.method === 'POST') {
            const result = await daily.runDailyReport({ env, now: now + 86_400_000 });
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ emailed: result.emailed, summary: result.summary }));
            return;
          }
          const { jsonStore } = (await server.ssrLoadModule('/netlify/lib/blobs.ts')) as typeof BlobsModule;
          const summary = await daily.summariseDay(usage.istDay(now), jsonStore(usage.USAGE_STORE), { alertDevices: 0, reports: 0 });
          res.setHeader('content-type', 'text/html; charset=utf-8');
          res.end(daily.dailyEmail(summary, null, 'https://halcyonweather.com').html);
        } catch (error) {
          server.config.logger.error(`[daily-report-dev] ${error instanceof Error ? error.message : String(error)}`);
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
