// /api/products: все товары склада, общие для всех устройств.
//   GET /api/products            список
//   POST /api/products           добавить
//   PUT /api/products/<id>       изменить
// Если у товара новая картинка, POST и PUT принимают форму: поле product (JSON) и файл image.
//   DELETE /api/products/<id>    удалить (помечается в базе, не стирается)
import { CATEGORIES, COLORS, type ImageCredit, type Product } from '../shared/types'
import type { Env } from './env'
import { errorResponse, jsonResponse } from './http'
import { fitMetadata, parseCredit } from './image-credit'
import { readImage } from './image-file'
import type { ImageMeta } from './image-check'
import { reviewImage, toCheck } from './image-review'

const SELECT_PRODUCTS = `
  SELECT p.id, p.sku, p.name, p.category, p.unit, p.price, p.cost,
         p.min_stock AS minStock, p.expiry_date AS expiryDate, p.color,
         p.description, p.image_version AS imageVersion, s.qty AS stock
  FROM products p JOIN stock s ON s.product_id = p.id
  WHERE p.deleted_at IS NULL`

type Nullable = 'expiryDate' | 'color' | 'description' | 'imageVersion'
type ProductRow = Omit<Product, Nullable> & {
  expiryDate: string | null
  color: Product['color'] | null
  description: string | null
  imageVersion: number
}

// Пустые значения из базы в ответ не попадают.
function toProduct({ expiryDate, color, description, imageVersion, ...row }: ProductRow): Product {
  return {
    ...row,
    ...(expiryDate && { expiryDate }),
    ...(color && { color }),
    ...(description && { description }),
    ...(imageVersion && { imageVersion }),
  }
}

type Fields = Omit<Product, 'id' | 'sku' | 'stock' | 'imageVersion'> & { stock?: number }

/** Проверяет тело запроса: доступ открыт всем, поэтому не доверяем ничему. */
function parseProduct(body: unknown): Fields | null {
  if (typeof body !== 'object' || body === null) return null
  const o = body as Record<string, unknown>

  const text = (v: unknown, max: number) =>
    typeof v === 'string' && v.trim() !== '' && v.trim().length <= max ? v.trim() : null
  const price = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)
  const count = (v: unknown) =>
    typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null

  const name = text(o.name, 100)
  const unit = text(o.unit, 10)
  const category = CATEGORIES.find((c) => c === o.category)
  const sale = price(o.price)
  const cost = price(o.cost)
  const minStock = count(o.minStock)
  // Остаток при изменении товара присылают, только если его поменяли.
  const stock = o.stock === undefined ? undefined : count(o.stock)
  const color = COLORS.find((c) => c.id === o.color)?.id
  const description = o.description === undefined ? '' : o.description
  const expiry = o.expiryDate

  if (
    name === null ||
    unit === null ||
    category === undefined ||
    sale === null ||
    cost === null ||
    minStock === null ||
    stock === null ||
    (o.color !== undefined && color === undefined) ||
    typeof description !== 'string' ||
    description.length > 500 ||
    !(expiry === undefined || (typeof expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(expiry)))
  ) {
    return null
  }
  return {
    name,
    category,
    unit,
    price: sale,
    cost,
    minStock,
    ...(stock !== undefined && { stock }),
    ...(color && { color }),
    ...(description.trim() && { description: description.trim() }),
    ...(typeof expiry === 'string' && { expiryDate: expiry }),
  }
}

type Image = NonNullable<Awaited<ReturnType<typeof readImage>>>

async function readBody(request: Request): Promise<{ p: Fields; image?: Image; credit?: ImageCredit } | null> {
  try {
    if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data')) {
      const p = parseProduct(await request.json())
      return p && { p }
    }
    const form = await request.formData()
    const p = parseProduct(JSON.parse(String(form.get('product'))))
    const image = await readImage(form.get('image'))
    // Подпись нужна только вместе с картинкой, которую она описывает.
    const credit = parseCredit(JSON.parse(String(form.get('credit') ?? 'null')))
    return p && image && { p, image, ...(credit && { credit }) }
  } catch {
    return null
  }
}

// Каждая новая картинка получает свой ключ «id.версия»: старую не отдадут из кеша.
// Заодно модель со зрением оценивает картинку, оценка хранится рядом с ней. Не получилось — сохраняем без оценки.
async function storeImage(
  env: Env,
  id: string,
  image: Image,
  subject: { name: string; category: string; description?: string },
  credit?: ImageCredit,
): Promise<number> {
  const version = Date.now()
  // Фото из интернета оцениваем по тем же правилам, что при поиске.
  const review = await reviewImage(env, image.bytes, image.type, { subject, found: !!credit })
  const metadata: ImageMeta = {
    type: image.type,
    ...(review && { check: toCheck(review, 1) }),
    ...(credit && { credit }),
  }
  await env.PRODUCT_IMAGES.put(`${id}.${version}`, image.bytes, { metadata: fitMetadata(metadata) })
  return version
}

const selectOne = (db: D1Database, id: string) =>
  db.prepare(`${SELECT_PRODUCTS} AND p.id = ?1`).bind(id)

async function addProduct(request: Request, env: Env): Promise<Response> {
  const body = await readBody(request)
  if (!body || body.p.stock === undefined) return errorResponse(400, 'Проверьте поля товара')
  const { p, image, credit } = body

  const id = crypto.randomUUID()
  // Картинку пишем до товара: когда его увидят другие устройства, она уже в KV.
  const version = image ? await storeImage(env, id, image, p, credit) : 0
  const db = env.DB
  // batch выполняется одной транзакцией: товар и его остаток появляются вместе.
  const results = await db.batch<ProductRow>([
    db
      .prepare(
        // Удалённые товары тоже считаются, поэтому артикулы не повторяются.
        `INSERT INTO products (id, sku, name, category, unit, price, cost, min_stock, expiry_date, color,
                               description, image_version)
         VALUES (?1, 'WH-' || printf('%04d', 1 + (SELECT COUNT(*) FROM products)),
                 ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)`,
      )
      .bind(
        id,
        p.name,
        p.category,
        p.unit,
        p.price,
        p.cost,
        p.minStock,
        p.expiryDate ?? null,
        p.color ?? null,
        p.description ?? null,
        version,
      ),
    db.prepare('INSERT INTO stock (product_id, qty) VALUES (?1, ?2)').bind(id, p.stock),
    selectOne(db, id),
  ])

  return jsonResponse(toProduct(results[2]!.results[0]!), 201)
}

async function updateProduct(request: Request, env: Env, id: string): Promise<Response> {
  const body = await readBody(request)
  if (!body) return errorResponse(400, 'Проверьте поля товара')
  const { p, image, credit } = body

  const db = env.DB
  const old = await selectOne(db, id).first<ProductRow>()
  if (!old) return errorResponse(404, 'Товар не найден')

  const version = image ? await storeImage(env, id, image, p, credit) : old.imageVersion

  const results = await db.batch<ProductRow>([
    db
      .prepare(
        `UPDATE products SET name = ?2, category = ?3, unit = ?4, price = ?5, cost = ?6,
           min_stock = ?7, expiry_date = ?8, color = ?9, description = ?10, image_version = ?11
         WHERE id = ?1`,
      )
      .bind(
        id,
        p.name,
        p.category,
        p.unit,
        p.price,
        p.cost,
        p.minStock,
        p.expiryDate ?? null,
        p.color ?? null,
        p.description ?? null,
        version,
      ),
    ...(p.stock === undefined
      ? []
      : [db.prepare('UPDATE stock SET qty = ?2 WHERE product_id = ?1').bind(id, p.stock)]),
    selectOne(db, id),
  ])

  return jsonResponse(toProduct(results.at(-1)!.results[0]!))
}

async function deleteProduct(db: D1Database, id: string): Promise<Response> {
  const { meta } = await db
    .prepare("UPDATE products SET deleted_at = datetime('now') WHERE id = ?1 AND deleted_at IS NULL")
    .bind(id)
    .run()
  return meta.changes === 0 ? errorResponse(404, 'Товар не найден') : jsonResponse({ id })
}

export async function handleProducts(request: Request, env: Env, id?: string): Promise<Response> {
  if (id) {
    if (request.method === 'PUT') return updateProduct(request, env, id)
    if (request.method === 'DELETE') return deleteProduct(env.DB, id)
    return errorResponse(405, 'Поддерживаются только PUT и DELETE')
  }
  if (request.method === 'GET') {
    // Новые сверху, дальше стартовый каталог по порядку.
    const { results } = await env.DB
      .prepare(`${SELECT_PRODUCTS} ORDER BY p.created_at DESC, p.rowid`)
      .all<ProductRow>()
    return jsonResponse(results.map(toProduct))
  }
  if (request.method === 'POST') return addProduct(request, env)
  return errorResponse(405, 'Поддерживаются только GET и POST')
}
