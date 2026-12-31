import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import type { handleAiRequest as HandleAiRequest } from '../server/gateway.ts';
import type { handleNotifyRequest as HandleNotifyRequest } from '../server/push.ts';
import type { handleReportRequest as HandleReportRequest } from '../server/report.ts';
import type { handleStationRequest as HandleStationRequest } from '../server/station.ts';
import type { handleRainRequest as HandleRainRequest } from '../server/rain.ts';
import type * as ForecastModule from '../server/forecast.ts';
import type * as ClimateModule from '../server/weatherPages/climate.ts';
import type * as WhereModule from '../server/where.ts';
import type * as PagesModule from '../server/weatherPages/pages.ts';
import type * as RenderModule from '../server/weatherPages/render.ts';
import { SITE_URL } from '../shared/site.ts';
import type * as UsageModule from '../server/usage.ts';
import type * as DailyReportModule from '../server/dailyReport.ts';
import type * as BlobsModule from '../server/blobs.ts';
import type * as ReportModule from '../server/report.ts';
import { openNodeSocket } from './node-socket.ts';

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
 * module the Cloudflare Worker deploys, so the AI flow can be exercised locally with
 * keys from `.env.local` and without any extra tooling.
 */
export function aiGatewayDev(): Plugin {
  return {
    name: 'halcyon:ai-gateway-dev',
    apply: 'serve',
    configureServer(server) {
      const env: Record<string, string> = { ...readProjectEnv(server.config.root, server.config.mode), HALCYON_LOCAL_DEV: 'true' };

      // The Worker's edge cache, in memory: MET Norway asks that answers are not fetched twice.
      const stored = new Map<string, Response>();
      const forecastCache = {
        match: async (url: string) => stored.get(url)?.clone(),
        put: async (url: string, answer: Response) => void stored.set(url, answer),
      } as unknown as Cache;

      let byPath: Map<string, PagesModule.PublishedPage> | null = null;

      // The same host setup the Worker does: mail goes out over Node's TLS.
      const prepare = async () => {
        const report = (await server.ssrLoadModule('/server/report.ts')) as typeof ReportModule;
        report.setMailSocket(openNodeSocket);
      };

      // Cloudflare guesses a visitor's city from the connection; on this computer everyone is in Kolkata.
      server.middlewares.use('/api/where', async (_req, res) => {
        const { handleWhere } = (await server.ssrLoadModule('/server/where.ts')) as typeof WhereModule;
        res.setHeader('content-type', 'application/json');
        res.end(await handleWhere({ city: 'Kolkata', region: 'West Bengal', country: 'IN', latitude: '22.5626', longitude: '88.3630' }).text());
      });

      server.middlewares.use('/api/station', async (req, res) => {
        try {
          const { handleStationRequest } = (await server.ssrLoadModule('/server/station.ts')) as { handleStationRequest: typeof HandleStationRequest };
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

      // The weather pages, the town lists and 404.html, which the build writes to files, drawn on request.
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0] ?? '';
        const page = /^\/(?:[a-z]{2}\/)?(?:weather|aqi)(?:\/|$)|^\/[a-z]{2}$/.test(path);
        if (!page && path !== '/page.js' && !/^\/(?:towns|map|usual)\/\w+\.json$/.test(path)) return next();
        const send = (status: number, type: string, body: string) => {
          res.statusCode = status;
          res.setHeader('content-type', type);
          res.end(body);
        };
        try {
          if (path === '/page.js') return send(200, 'text/javascript', "import '/src/page/main.ts';");
          const { mapPieces, publishedPages, townLists } = (await server.ssrLoadModule('/server/weatherPages/pages.ts')) as typeof PagesModule;
          if (!page) {
            const name = path.replace(/^\/\w+\/|\.json$/g, '');
            const { usualPieces } = (await server.ssrLoadModule('/server/weatherPages/climate.ts')) as typeof ClimateModule;
            const list = (path.startsWith('/map/') ? mapPieces() : path.startsWith('/usual/') ? usualPieces() : townLists()).get(name);
            return send(list ? 200 : 404, 'application/json', JSON.stringify(list ?? []));
          }
          byPath ??= new Map(publishedPages().map((p) => [p.path, p]));
          const found = byPath.get(path);
          const { renderFallback } = (await server.ssrLoadModule('/server/weatherPages/render.ts')) as typeof RenderModule;
          return send(found ? 200 : 404, 'text/html; charset=utf-8', found ? found.render(SITE_URL) : renderFallback(SITE_URL));
        } catch (error) {
          server.config.logger.error(`[pages-dev] ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
          return send(500, 'text/plain', 'See the terminal.');
        }
      });

      server.middlewares.use('/api/forecast', async (req, res) => {
        try {
          const { handleForecastRequest } = (await server.ssrLoadModule('/server/forecast.ts')) as typeof ForecastModule;
          const response = await handleForecastRequest(toFetchRequest(req, '/api/forecast'), { cache: forecastCache });
          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(await response.text());
        } catch (error) {
          server.config.logger.error(`[forecast-dev] ${error instanceof Error ? error.message : String(error)}`);
          res.statusCode = 500;
          res.end();
        }
      });

      server.middlewares.use('/api/rain', async (req, res) => {
        try {
          await prepare();
          const { handleRainRequest } = (await server.ssrLoadModule('/server/rain.ts')) as { handleRainRequest: typeof HandleRainRequest };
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
          const { handleNotifyRequest } = (await server.ssrLoadModule('/server/push.ts')) as { handleNotifyRequest: typeof HandleNotifyRequest };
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
          await prepare();
          const { handleReportRequest } = (await server.ssrLoadModule('/server/report.ts')) as { handleReportRequest: typeof HandleReportRequest };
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
            const usage = (await server.ssrLoadModule('/server/usage.ts')) as typeof UsageModule;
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

      // Development only: preview the daily report email (GET), or send it (POST) when SMTP is set.
      server.middlewares.use('/__dev/daily-report', async (req, res) => {
        try {
          await prepare();
          const daily = (await server.ssrLoadModule('/server/dailyReport.ts')) as typeof DailyReportModule;
          const usage = (await server.ssrLoadModule('/server/usage.ts')) as typeof UsageModule;
          const now = Date.now();
          if (req.method === 'POST') {
            const result = await daily.runDailyReport({ env, now: now + 86_400_000 });
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({ emailed: result.emailed, summary: result.summary }));
            return;
          }
          const { jsonStore } = (await server.ssrLoadModule('/server/blobs.ts')) as typeof BlobsModule;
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
          const { handleAiRequest } = (await server.ssrLoadModule('/server/gateway.ts')) as { handleAiRequest: typeof HandleAiRequest };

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
