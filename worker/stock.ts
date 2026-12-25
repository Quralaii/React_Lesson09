// /api/stock: общие остатки в базе D1.
import { errorResponse, jsonResponse } from './http'

// Все остатки в виде { "id товара": количество }.
const SELECT_ALL = 'SELECT product_id, qty FROM stock'

interface StockRow {
  product_id: string
  qty: number
}

function stockResponse(rows: StockRow[]): Response {
  return jsonResponse(Object.fromEntries(rows.map((r) => [r.product_id, r.qty])))
}

export async function readStock(db: D1Database): Promise<Record<string, number>> {
  const { results } = await db.prepare(SELECT_ALL).all<StockRow>()
  return Object.fromEntries(results.map((r) => [r.product_id, r.qty]))
}

async function changeStock(request: Request, db: D1Database): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(400, 'Тело запроса должно быть JSON')
  }

  const { id, delta } = (body ?? {}) as { id?: unknown; delta?: unknown }
  // Любое целое число, кроме нуля: +5 это приход, -88 это расход.
  if (typeof id !== 'string' || typeof delta !== 'number' || !Number.isSafeInteger(delta) || delta === 0) {
    return errorResponse(400, 'Нужны id (строка) и delta (целое число, не 0)')
  }

  // Новое значение считает сама база, поэтому одновременные нажатия не теряются.
  // MAX не даёт остатку уйти ниже нуля.
  const [update, select] = await db.batch<StockRow>([
    db
      .prepare(
        `UPDATE stock SET qty = MAX(qty + ?1, 0) WHERE product_id = ?2
           AND product_id NOT IN (SELECT id FROM products WHERE deleted_at IS NOT NULL)`,
      )
      .bind(delta, id),
    db.prepare(SELECT_ALL),
  ])

  if (update!.meta.changes === 0) return errorResponse(404, 'Товар не найден')
  return stockResponse(select!.results)
}

export async function handleStock(request: Request, db: D1Database): Promise<Response> {
  if (request.method === 'GET') return jsonResponse(await readStock(db))
  if (request.method === 'POST') return changeStock(request, db)
  return errorResponse(405, 'Поддерживаются только GET и POST')
}
