import { bindings, defineConfig, exports } from 'cf/config'

export default defineConfig(() => ({
  worker: {
    name: 'react-lesson-demo',
    compatibilityDate: '2026-12-01',
    entrypoint: './worker/index.ts',
    exports: {
      // Durable Object, который рассылает изменения по WebSocket (worker/stock-hub.ts).
      StockHub: exports.durableObject({ storage: 'sqlite' }),
    },
    env: {
      // База D1 с общими остатками (таблица stock, см. migrations/).
      DB: bindings.d1({
        name: 'react-lesson-db',
        id: '50c9b14e-2373-4dbf-b355-ca700e8d14bb',
      }),
      // Картинки товаров: ключ — id товара (scripts/upload-images.mjs).
      PRODUCT_IMAGES: bindings.kv({ id: 'f8efc3678a4840438bf5bb0e4767c25a' }),
      // Workers AI рисует картинки новых товаров. Локальной копии нет: и в разработке идёт в Cloudflare.
      AI: bindings.ai({ dev: { remote: true } }),
    },
    assets: {
      // Serve index.html for unknown routes (SPA) ...
      notFoundHandling: 'single-page-application',
      // ... but run the Worker first for API requests.
      runWorkerFirst: ['/api/*'],
    },
  },
}))
