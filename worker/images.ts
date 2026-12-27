// GET /api/images/<id товара>: отдаёт картинку из KV.
import { errorResponse } from './http'
import type { ImageMeta } from './image-check'
import { creditHeaders } from './image-credit'
import { checkHeaders } from './image-review'

export async function handleImage(request: Request, images: KVNamespace, id: string) {
  if (request.method !== 'GET') return errorResponse(405, 'Метод не поддерживается')

  const found = /^[\w-]{1,64}(\.\d{1,15})?$/.test(id)
    ? await images.getWithMetadata<ImageMeta>(id, 'stream')
    : null
  if (!found?.value) return errorResponse(404, 'Картинка не найдена')

  return new Response(found.value, {
    headers: {
      // У загруженных и нарисованных AI тип в метаданных, стартовые — SVG без них.
      'Content-Type': found.metadata?.type ?? 'image/svg+xml',
      'Cache-Control': 'public, max-age=3600',
      // SVG может содержать скрипты: запрещаем их, если файл откроют напрямую.
      'Content-Security-Policy': "default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
      // Оценка модели со зрением, если картинку уже проверяли.
      ...(found.metadata?.check && checkHeaders(found.metadata.check)),
      // Автор, лицензия и файл, если фото из интернета.
      ...creditHeaders(found.metadata?.credit),
    },
  })
}
