/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { aiGatewayDev } from './dev/ai-gateway-dev.ts';
import { findDev } from './dev/find-plugin.ts';
import { seoFiles } from './dev/seo-plugin.ts';

const THEME = '#0b1430';

export default defineConfig({
  plugins: [
    react(),
    aiGatewayDev(),
    seoFiles(),
    findDev(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      // The glob below already picks up everything the app shell needs offline.
      includeAssets: [],
      manifest: {
        id: '/',
        name: 'Halcyon — AI Weather',
        short_name: 'Halcyon',
        description: 'Hyper-local forecasts, air quality and a personal weather concierge that plans your day around the sky.',
        lang: 'en',
        dir: 'ltr',
        start_url: '/?source=pwa',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        // Tablets and folding phones may turn the app; the layout follows.
        orientation: 'any',
        background_color: THEME,
        theme_color: THEME,
        categories: ['weather', 'lifestyle', 'travel'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'maskable-icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'monochrome-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
        ],
        // Android shows these beside its Install button.
        screenshots: [
          ...['today', 'rainmap', 'air', 'outlook', 'assistant'].map((name, i) => ({
            src: `screenshots/${name}.jpg`,
            sizes: '780x1688',
            type: 'image/jpeg',
            form_factor: 'narrow' as const,
            label: ['Today at a glance', 'Live rain map', 'Air quality', 'The next 14 days', 'Ask about any city'][i] ?? '',
          })),
          { src: 'screenshots/desktop.jpg', sizes: '1920x1200', type: 'image/jpeg', form_factor: 'wide', label: 'On a computer' },
        ],
        shortcuts: [
          { name: 'Ask Halcyon AI', short_name: 'Ask AI', url: '/?tab=assistant', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: '14-day outlook', short_name: 'Outlook', url: '/?tab=forecast', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Saved places', short_name: 'Places', url: '/?tab=places', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}', '**/*-latin-*.woff2'],
        // Each language is its own file, fetched only by people who choose it (cached below),
        // so installing the app never downloads all 30.
        // The photographs of the sky come one by one, as the weather asks for them (cached below).
        // Share images and the large install icons are fetched by browsers and social apps themselves,
        // so they stay out of the offline copy too (about 600 KB less on a slow connection).
        // The street map's library is large and of no use offline: only people who open the map fetch it.
        globIgnores: ['sky/**', '**/assets/lang-*.js', '**/assets/words-*.js', '**/assets/maplibre*', '**/page.js', '**/seo.css', '**/404.html', '**/og-image*.png', '**/pwa-512x512.png', '**/maskable-icon-*.png', '**/monochrome-icon-*.png', '**/apple-touch-icon-*.png'],
        // Pages are stored under the addresses they are opened by, so nothing is fetched through a redirect.
        manifestTransforms: [
          (entries) => ({ manifest: entries.map((entry) => ({ ...entry, url: entry.url.replace(/(^|\/)index\.html$/, '') || '/' })), warnings: [] }),
        ],
        navigateFallback: '/',
        // Server-rendered and static pages, and plain files opened by address, load from the network, never as the app shell.
        // The address is tested together with its query, so "/hi?fbclid=…" has to match too.
        navigateFallbackDenylist: [/^\/api\//, /^\/weather/, /^\/[a-z]{2}\/weather/, /^\/aqi/, /^\/[a-z]{2}\/aqi/, /^\/[a-z]{2}\/?(\?|$)/, /^\/[^?]*\.[a-z0-9]+(\?|$)/i, /^\/\.well-known\//, /^\/privacy/, /^\/about/, /^\/terms/, /^\/contact/, /^\/sitemaps?/, /^\/towns\//],
        cleanupOutdatedCaches: true,
        // Push alerts: shows notifications and opens the app when one is tapped.
        importScripts: ['push-sw.js'],
        runtimeCaching: [
          {
            // File names change with their content, so a cached language is never stale.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/lang-[\w-]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'halcyon-languages', expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            // The street map's library, kept once the map has been opened.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/maplibre[\w.-]+$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'halcyon-map', expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 180 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Town names on the rain map and the usual temperatures around a place.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/(?:map|usual)\/\w+\.json$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'halcyon-places', expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 90 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // The place search's files, kept as they are read: the last few searches work offline.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/find\/[\w-]+\.json$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'halcyon-find', expiration: { maxEntries: 24, maxAgeSeconds: 60 * 60 * 24 * 60 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // Photographs of the sky, named after their content: the last dozen stay on the phone.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/sky\/[a-z-]+\.[0-9a-f]{6}\./.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'halcyon-sky', expiration: { maxEntries: 12, maxAgeSeconds: 60 * 60 * 24 * 180 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // The sun, the moon and the stars stay for good.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/sky\/[a-z-]+\.(?:webp|bin)$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'halcyon-heavens', expiration: { maxEntries: 6, maxAgeSeconds: 60 * 60 * 24 * 365 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.endsWith('.woff2'),
            handler: 'CacheFirst',
            options: { cacheName: 'halcyon-fonts', expiration: { maxEntries: 24, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    // The site's security rules allow fonts as files only, not written into the styles.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    sourcemap: false,
    cssMinify: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      // The app, and the script that puts live weather into the weather pages.
      input: { index: fileURLToPath(new URL('./index.html', import.meta.url)), page: fileURLToPath(new URL('./src/page/main.ts', import.meta.url)) },
      output: {
        // The pages are files of their own that name this script, so its name never changes (see public/_headers).
        entryFileNames: (chunk) => (chunk.name === 'page' ? 'page.js' : 'assets/[name]-[hash].js'),
        // Stable vendor chunks: app updates don't invalidate cached libraries.
        manualChunks(id) {
          // The weather pages' words: one small file per language, fetched by its readers only.
          const pageWords = /[\\/]server[\\/]weatherPages[\\/]i18n[\\/](?:climate[\\/])?([a-z]{2})\.ts$/.exec(id);
          if (pageWords) return `words-${pageWords[1]}`;
          const dictionary = /[\\/]src[\\/]i18n[\\/]dicts[\\/](\w+)\.ts$/.exec(id);
          if (dictionary) return `lang-${dictionary[1]}`;
          // English ships with the app (and offline), never inside another language's file.
          if (/[\\/]src[\\/]i18n[\\/]en\.ts$/.test(id)) return 'i18n-en';
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          // Motion is left to Rollup, so the features loaded later (src/ui/motionFeatures.ts) get their own file.
          if (/[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/.test(id)) return undefined;
          if (id.includes('@tanstack')) return 'query';
          if (id.includes('lucide-react')) return 'icons';
          // The rain map's library, fetched when the map is opened.
          if (id.includes('maplibre-gl')) return 'maplibre';
          return 'vendor';
        },
      },
    },
  },
  server: { port: 5173 },
  preview: { port: 4173 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'server/**/*.test.ts', 'worker/**/*.test.ts'],
  },
});
