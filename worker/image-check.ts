// POST /api/image-check { "id": "..." }: модель со зрением оценивает уже сохранённую картинку товара.
// Оценка записывается в метаданные картинки в KV, дальше её отдаёт /api/images в заголовках.
import type { ImageCheck } from '../shared/types'
import type { Env } from './env'
import { CHECK_LIMIT, takeAttempt } from './generate-image'
import { errorResponse, jsonResponse } from './http'
import { sniffImage } from './image-file'
import { reviewImage, toCheck } from './image-review'

export interface ImageMeta {
  type?: string
  check?: ImageCheck
}

interface Row {
  name: string
  category: string
  description: string | null
  image_version: number
}

export async function handleImageCheck(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return errorResponse(405, 'Поддерживается только POST')

  const id = await request
    .json()
    .then((b) => (b as { id?: unknown }).id)
    .catch(() => undefined)
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id)) return errorResponse(400, 'Не указан товар')

  const product = await env.DB.prepare(
    'SELECT name, category, description, image_version FROM products WHERE id = ?1 AND deleted_at IS NULL',
  )
    .bind(id)
    .first<Row>()
  if (!product) return errorResponse(404, 'Товар не найден')
  if (!product.image_version) return errorResponse(400, 'У товара нет своей картинки: проверять нечего')

  const key = `${id}.${product.image_version}`
  const stored = await env.PRODUCT_IMAGES.getWithMetadata<ImageMeta>(key, 'arrayBuffer')
  if (!stored.value) return errorResponse(404, 'Картинка не найдена')
  const bytes = new Uint8Array(stored.value)
  const type = sniffImage(bytes)
  if (!type) return errorResponse(400, 'Эту картинку модель проверить не может')

  if (!(await takeAttempt(env.DB, CHECK_LIMIT))) {
    return errorResponse(429, 'Лимит обращений к ИИ на сегодня исчерпан')
  }

  const review = await reviewImage(env, bytes, type, {
    subject: {
      name: product.name,
      category: product.category,
      ...(product.description && { description: product.description }),
    },
  })
  if (!review) return errorResponse(502, 'Модель не смогла проверить картинку. Попробуйте ещё раз.')

  const check = toCheck(review, 1)
  await env.PRODUCT_IMAGES.put(key, bytes, { metadata: { type, check } satisfies ImageMeta })
  return jsonResponse({ check })
}
