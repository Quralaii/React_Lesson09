// /api/products: товары, добавленные через форму, общие для всех устройств.
import { CATEGORIES, type Product } from '../shared/types'
import { errorResponse, jsonResponse } from './http'
import { buildSeed } from './seed'

// Артикулы новых товаров продолжают нумерацию стартового каталога.
const SEED_COUNT = buildSeed().products.length

const SELECT_PRODUCTS = `
  SELECT p.id, p.sku, p.name, p.category, p.unit, p.price, p.cost,
         p.min_stock AS minStock, p.expiry_date AS expiryDate, s.qty AS stock
  FROM products p JOIN stock s ON s.product_id = p.id`

type ProductRow = Omit<Product, 'expiryDate'> & { expiryDate: string | null }

function toProduct({ expiryDate, ...row }: ProductRow): Product {
  return expiryDate ? { ...row, expiryDate } : row
}

type NewProduct = Omit<Product, 'id' | 'sku'>

/** Проверяет тело запроса: доступ открыт всем, поэтому не доверяем ничему. */
function parseProduct(body: unknown): NewProduct | null {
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
  const stock = count(o.stock)
  const minStock = count(o.minStock)
  const expiry = o.expiryDate
  const expiryOk =
    expiry === undefined || (typeof expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(expiry))

  if (
    name === null ||
    unit === null ||
    category === undefined ||
    sale === null ||
    cost === null ||
    stock === null ||
    minStock === null ||
    !expiryOk
  ) {
    return null
  }
  return {
    name,
    category,
    unit,
    price: sale,
    cost,
    stock,
    minStock,
    ...(typeof expiry === 'string' && { expiryDate: expiry }),
  }
}

async function addProduct(request: Request, db: D1Database): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(400, 'Тело запроса должно быть JSON')
  }
  const p = parseProduct(body)
  if (!p) return errorResponse(400, 'Проверьте поля товара')

  const id = crypto.randomUUID()
  // batch выполняется одной транзакцией: товар и его остаток появляются вместе.
  const results = await db.batch<ProductRow>([
    db
      .prepare(
        `INSERT INTO products (id, sku, name, category, unit, price, cost, min_stock, expiry_date)
         VALUES (?1, 'WH-' || printf('%04d', ?2 + 1 + (SELECT COUNT(*) FROM products)),
                 ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
      )
      .bind(id, SEED_COUNT, p.name, p.category, p.unit, p.price, p.cost, p.minStock, p.expiryDate ?? null),
    db.prepare('INSERT INTO stock (product_id, qty) VALUES (?1, ?2)').bind(id, p.stock),
    db.prepare(`${SELECT_PRODUCTS} WHERE p.id = ?1`).bind(id),
  ])

  return jsonResponse(toProduct(results[2]!.results[0]!), 201)
}

export async function handleProducts(request: Request, db: D1Database): Promise<Response> {
  if (request.method === 'GET') {
    // Новые сверху, как и при добавлении на странице.
    const { results } = await db
      .prepare(`${SELECT_PRODUCTS} ORDER BY p.rowid DESC`)
      .all<ProductRow>()
    return jsonResponse(results.map(toProduct))
  }
  if (request.method === 'POST') return addProduct(request, db)
  return errorResponse(405, 'Поддерживаются только GET и POST')
}
