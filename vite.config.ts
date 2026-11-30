import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// Adresse publique : https://etiennegrassot.github.io/egk-dossier/
export default defineConfig({
  base: '/egk-dossier/',
  // Compatibilité avec les iPhone qui ne sont pas sur la toute dernière version d'iOS.
  build: { target: ['es2020', 'safari15'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Mise à jour automatique : une ancienne version ne peut jamais rester bloquée sur le téléphone.
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icons/favicon.ico', 'icons/apple-touch-icon-180x180.png'],
      manifest: {
        name: 'EGK Dossier Acquisition',
        short_name: 'EGK Dossier',
        description: 'Dossiers d’acquisition EGK Consulting',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#3F3A96',
        background_color: '#ffffff',
        icons: [
          { src: 'icons/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'icons/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tout est mis en cache, polices comprises : l'app marche en mode avion.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,jpg}'],
        // Le générateur de PDF (chargé à la demande) est gros : on l'autorise dans le cache hors ligne.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/diag\.html/],
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        // Écrans de démarrage iOS : lus par iOS à l'installation, inutile de les précacher.
        // Le convertisseur HEIC (1,3 Mo) n'est pas téléchargé à l'installation : il alourdirait
        // le premier lancement sur réseau faible. Il est mis en cache la première fois qu'il sert.
        globIgnores: ['splash/**', '**/heic2any-*.js'],
        runtimeCaching: [
          {
            // Lecteur de texte (OCR) : téléchargé à la première utilisation, puis disponible hors connexion.
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/(tesseract\.js|tesseract\.js-core|@tesseract\.js-data)/,
            handler: 'CacheFirst',
            options: { cacheName: 'egk-ocr', expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: /heic2any-.*\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'egk-heic', expiration: { maxEntries: 2 } },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
