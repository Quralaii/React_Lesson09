// GET /api/images/<id товара>: отдаёт картинку из KV.
import { errorResponse } from './http'

export async function handleImage(request: Request, images: KVNamespace, id: string) {
  if (request.method !== 'GET') return errorResponse(405, 'Метод не поддерживается')

  const found = /^[\w-]{1,64}(\.\d{1,6})?$/.test(id)
    ? await images.getWithMetadata<{ type?: string }>(id, 'stream')
    : null
  if (!found?.value) return errorResponse(404, 'Картинка не найдена')

  return new Response(found.value, {
    headers: {
      // Картинки от Workers AI — JPEG, нарисованные заранее — SVG без метаданных.
      'Content-Type': found.metadata?.type ?? 'image/svg+xml',
      'Cache-Control': 'public, max-age=3600',
      // SVG может содержать скрипты: запрещаем их, если файл откроют напрямую.
      'Content-Security-Policy': "default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
