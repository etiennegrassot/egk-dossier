import { defineConfig, devices } from '@playwright/test'

/**
 * Tests de bout en bout en émulation mobile : `npm run test:e2e`.
 * L'application est construite puis servie localement, comme sur GitHub Pages.
 */
const PORT = 4174

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}/egk-dossier/`,
    // Le service worker mettrait en cache une version précédente entre deux lancements.
    serviceWorkers: 'block',
    locale: 'fr-FR',
    acceptDownloads: true,
  },
  projects: [
    { name: 'iPhone 14', use: { ...devices['iPhone 14'] } },
    { name: 'Pixel 7', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/egk-dossier/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
