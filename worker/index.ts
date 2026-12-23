import { handleProducts } from './products'
import { buildSeed } from './seed'
import { handleStock } from './stock'

// Привязки из cloudflare.config.ts.
interface Env {
  DB: D1Database
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname === '/api/stock') {
      return handleStock(request, env.DB)
    }

    if (url.pathname === '/api/products') {
      return handleProducts(request, env.DB)
    }

    // Начальные данные склада. Дальше клиент хранит состояние в localStorage.
    if (url.pathname === '/api/inventory') {
      return Response.json(buildSeed(), {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true })
    }

    return Response.json({ error: 'Not found' }, { status: 404 })
  },
} satisfies ExportedHandler<Env>
