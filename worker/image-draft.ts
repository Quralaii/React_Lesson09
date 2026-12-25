// POST /api/image-draft: черновик картинки для редактора. В KV не попадает.
//   mode=generate: name, category, description, color
//   mode=enhance:  photo (меньше 512×512)
import { CATEGORIES, COLORS } from '../shared/types'
import type { Env } from './env'
import { DAILY_LIMIT, drawImage, enhanceImage, takeAttempt } from './generate-image'
import { errorResponse } from './http'
import { readImage, sniffImage } from './image-file'

// Рисование, проверка и до трёх повторов: дольше, чем одна картинка.
const TIMEOUT_MS = 90_000

/** Возвращает функцию, рисующую картинку, или null, если поля не подходят. */
async function parseDraft(env: Env, form: FormData) {
  const mode = form.get('mode')

  if (mode === 'enhance') {
    const photo = await readImage(form.get('photo'))
    return photo && (() => enhanceImage(env, new Blob([photo.bytes], { type: photo.type })))
  }

  if (mode === 'generate') {
    const name = String(form.get('name') ?? '').trim()
    const description = String(form.get('description') ?? '').trim()
    const category = CATEGORIES.find((c) => c === form.get('category'))
    const color = COLORS.find((c) => c.id === form.get('color'))?.id
    if (!name || name.length > 100 || description.length > 500 || !category) return null
    return () => drawImage(env, { name, description, category, color })
  }

  return null
}

export async function handleImageDraft(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return errorResponse(405, 'Поддерживается только POST')

  let draw
  try {
    draw = await parseDraft(env, await request.formData())
  } catch {
    draw = null
  }
  if (!draw) return errorResponse(400, 'Не подходит фото или не заполнено название')

  if (!(await takeAttempt(env.DB))) {
    return errorResponse(429, `Лимит картинок на сегодня исчерпан (${DAILY_LIMIT})`)
  }

  try {
    const { bytes, check } = await Promise.race([
      draw(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)),
    ])
    return new Response(bytes, {
      headers: {
        'Content-Type': sniffImage(bytes) ?? 'image/jpeg',
        'Cache-Control': 'no-store',
        // Результат проверки для редактора. Заметка по-русски, поэтому в заголовке она закодирована.
        'X-Image-Verdict': check.verdict,
        'X-Image-Tries': String(check.tries),
        ...(check.score !== undefined && { 'X-Image-Score': String(check.score) }),
        ...(check.note && { 'X-Image-Note': encodeURIComponent(check.note) }),
      },
    })
  } catch (e) {
    console.error('Картинка не нарисована:', e)
    // 3030: фильтр безопасности модели. Бывает и по ошибке, повтор часто проходит.
    if (String(e).includes('3030:')) {
      return errorResponse(422, 'Фильтр модели отклонил результат. Попробуйте ещё раз или другое фото.')
    }
    return errorResponse(502, 'Workers AI не смог нарисовать картинку')
  }
}
