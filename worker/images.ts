// GET /api/images/<id товара>: отдаёт картинку из KV.
import { errorResponse } from './http'

export async function handleImage(request: Request, images: KVNamespace, id: string) {
  if (request.method !== 'GET') return errorResponse(405, 'Метод не поддерживается')

  const body = /^[\w-]{1,64}$/.test(id) ? await images.get(id, 'stream') : null
  if (!body) return errorResponse(404, 'Картинка не найдена')

  return new Response(body, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=3600',
      // SVG может содержать скрипты: запрещаем их, если файл откроют напрямую.
      'Content-Security-Policy': "default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
