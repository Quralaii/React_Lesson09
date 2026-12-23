// Загружает картинки из images/ в KV. Ключ — id товара, значение — SVG.
//   npm run images:upload              в KV на Cloudflare
//   npm run images:upload -- --local   в локальную копию для разработки
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'

// Тот же id, что у привязки PRODUCT_IMAGES в cloudflare.config.ts.
const NAMESPACE_ID = 'f8efc3678a4840438bf5bb0e4767c25a'

const images = new URL('../images/', import.meta.url)
const pairs = readdirSync(images)
  .filter((file) => file.endsWith('.svg'))
  .map((file) => ({ key: file.slice(0, -4), value: readFileSync(new URL(file, images), 'utf8') }))

// Запускаем CLI через node напрямую: так JSON не проходит через командную оболочку.
const { status } = spawnSync(
  process.execPath,
  [
    'node_modules/cf/bin/cf',
    'kv', 'keys', 'bulk-put',
    '--namespace-id', NAMESPACE_ID,
    '--body', JSON.stringify(pairs),
    ...process.argv.slice(2),
  ],
  { stdio: 'inherit' },
)
process.exit(status ?? 1)
