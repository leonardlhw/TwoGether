import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// The Java server's port (8080 unless TWOGETHER_API_PORT says otherwise, e.g. for a test copy).
const apiPort = process.env.TWOGETHER_API_PORT ?? '8080'
const proxy = {
  '/api': `http://localhost:${apiPort}`,
  '/ws': { target: `ws://localhost:${apiPort}`, ws: true },
}

export default defineConfig({
  // Shown in Settings, so you can see which version a phone is running.
  define: { __APP_VERSION__: JSON.stringify(new Date().toISOString().slice(0, 19).replace('T', ' ')) },
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a new version waits until you tap Update in the app's banner (UpdateBanner.tsx).
      registerType: 'prompt',
      // Never answer API calls or the live socket from the offline cache.
      workbox: { navigateFallbackDenylist: [/^\/api\//, /^\/ws/], importScripts: ['push-sw.js'] },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'TwoGether',
        short_name: 'TwoGether',
        description: 'Our private space to plan, spend, check in and decide together.',
        theme_color: '#e8576b',
        background_color: '#fff8f6',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  // In development the Java server runs on :8080; Vite forwards API calls and the live socket to it.
  // host: true lets a phone on the same Wi-Fi open the dev server.
  // allowedHosts lets a Cloudflare quick tunnel (https://...trycloudflare.com) reach the dev server.
  server: { host: true, proxy, allowedHosts: ['.trycloudflare.com'] },
  preview: { host: true, proxy },
})
