import type { Plugin } from 'vite';

/** The place search's files while developing; a build writes them into dist/ (scripts/build-pages.mts). */
export function findDev(): Plugin {
  let files: Promise<Map<string, string>> | null = null;
  return {
    name: 'halcyon:find-dev',
    configureServer(server) {
      server.middlewares.use('/find', (request, response, next) => {
        const name = /^\/([\w-]+)\.json/.exec(request.url ?? '')?.[1];
        if (!name) return next();
        // Made once, when first asked for: it takes a few seconds.
        files ??= import('./find-files.ts').then((m) => m.findFiles());
        files.then((all) => {
          const text = all.get(name);
          response.statusCode = text === undefined ? 404 : 200;
          response.setHeader('content-type', 'application/json');
          response.end(text ?? '{}');
        }, next);
      });
    },
  };
}
