// /api/stock: общие остатки в базе D1.

// Все остатки в виде { "id товара": количество }.
const SELECT_ALL = 'SELECT product_id, qty FROM stock'

interface StockRow {
  product_id: string
  qty: number
}

function stockResponse(rows: StockRow[]): Response {
  return Response.json(Object.fromEntries(rows.map((r) => [r.product_id, r.qty])), {
    headers: { 'Cache-Control': 'no-store' },
  })
}

function errorResponse(status: number, message: string): Response {
  return Response.json({ error: message }, { status })
}

async function changeStock(request: Request, db: D1Database): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(400, 'Тело запроса должно быть JSON')
  }

  const { id, delta } = (body ?? {}) as { id?: unknown; delta?: unknown }
  if (typeof id !== 'string' || (delta !== 1 && delta !== -1)) {
    return errorResponse(400, 'Нужны id (строка) и delta (1 или -1)')
  }

  // Новое значение считает сама база, поэтому одновременные нажатия не теряются.
  // MAX не даёт остатку уйти ниже нуля.
  const [update, select] = await db.batch<StockRow>([
    db.prepare('UPDATE stock SET qty = MAX(qty + ?1, 0) WHERE product_id = ?2').bind(delta, id),
    db.prepare(SELECT_ALL),
  ])

  if (update!.meta.changes === 0) return errorResponse(404, 'Товар не найден')
  return stockResponse(select!.results)
}

export async function handleStock(request: Request, db: D1Database): Promise<Response> {
  if (request.method === 'GET') {
    const { results } = await db.prepare(SELECT_ALL).all<StockRow>()
    return stockResponse(results)
  }
  if (request.method === 'POST') return changeStock(request, db)
  return errorResponse(405, 'Поддерживаются только GET и POST')
}
