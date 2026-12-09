import { defineConfig } from 'cf/config'

export default defineConfig(() => ({
  worker: {
    name: 'react-lesson-demo',
    compatibilityDate: '2026-12-01',
    entrypoint: './worker/index.ts',
    assets: {
      // Serve index.html for unknown routes (SPA) ...
      notFoundHandling: 'single-page-application',
      // ... but run the Worker first for API requests.
      runWorkerFirst: ['/api/*'],
    },
  },
}))
