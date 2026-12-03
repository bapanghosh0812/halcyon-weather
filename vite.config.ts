/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };
import { aiGatewayDev } from './dev/ai-gateway-dev.ts';
import { seoFiles } from './dev/seo-plugin.ts';

const THEME = '#0b1430';

export default defineConfig({
  plugins: [
    react(),
    aiGatewayDev(),
    seoFiles(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['logo-mark.png', 'favicon.ico', 'apple-touch-icon-180x180.png', 'badge-96x96.png', 'splash.css', 'seo.css', 'og-image.png'],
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
        orientation: 'portrait',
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
        shortcuts: [
          { name: 'Ask Halcyon AI', short_name: 'Ask AI', url: '/?tab=assistant', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: '14-day outlook', short_name: 'Outlook', url: '/?tab=forecast', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Saved places', short_name: 'Places', url: '/?tab=places', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}', '**/*-latin-*.woff2'],
        navigateFallback: '/index.html',
        // Server-rendered and static pages load from the network, never as the app shell.
        navigateFallbackDenylist: [/^\/api\//, /^\/weather/, /^\/[a-z]{2}\/weather/, /^\/privacy/, /^\/about/, /^\/sitemaps?/],
        cleanupOutdatedCaches: true,
        // Push alerts: shows notifications and opens the app when one is tapped.
        importScripts: ['push-sw.js'],
        runtimeCaching: [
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
    sourcemap: false,
    cssMinify: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Stable vendor chunks: app updates don't invalidate cached libraries.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react';
          if (/[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/.test(id)) return 'motion';
          if (id.includes('@tanstack')) return 'query';
          if (id.includes('lucide-react')) return 'icons';
          return 'vendor';
        },
      },
    },
  },
  server: { port: 5173 },
  preview: { port: 4173 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'netlify/**/*.test.ts'],
  },
});
