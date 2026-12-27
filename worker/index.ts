import { handleAssistant } from './assistant'
import type { Env } from './env'
import { handleImageCheck } from './image-check'
import { handleImageDraft } from './image-draft'
import { handleImageSearch } from './image-search'
import { handleImage } from './images'
import { handleProducts } from './products'
import { buildSeed } from './seed'
import { handleStock } from './stock'
import { StockHub } from './stock-hub'

// Cloudflare берёт класс Durable Object из главного модуля.
export { StockHub }

// Типы для ctx.exports.
declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: typeof import('./index')
      durableNamespaces: 'StockHub'
    }
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    // Один общий объект на весь склад: через него идут все соединения.
    const hub = ctx.exports.StockHub.getByName('main')

    if (url.pathname === '/api/ws') {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return Response.json({ error: 'Нужен WebSocket' }, { status: 426 })
      }
      return hub.fetch(request)
    }

    const productId = url.pathname.match(/^\/api\/products\/([\w-]{1,64})$/)?.[1]
    if (url.pathname === '/api/stock' || url.pathname === '/api/products' || productId) {
      const isStock = url.pathname === '/api/stock'
      const response = isStock
        ? await handleStock(request, env.DB)
        : await handleProducts(request, env, productId)
      // Изменение сохранено: сообщаем остальным устройствам, не задерживая ответ.
      if (request.method !== 'GET' && response.ok) {
        ctx.waitUntil(hub.notify(isStock ? 'stock' : 'products'))
      }
      return response
    }

    if (url.pathname === '/api/assistant') {
      return handleAssistant(request, env)
    }

    if (url.pathname === '/api/image-check') {
      return handleImageCheck(request, env)
    }

    if (url.pathname === '/api/image-search') {
      return handleImageSearch(request, env)
    }

    if (url.pathname === '/api/image-draft') {
      return handleImageDraft(request, env)
    }

    if (url.pathname.startsWith('/api/images/')) {
      return handleImage(request, env.PRODUCT_IMAGES, url.pathname.slice('/api/images/'.length))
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
