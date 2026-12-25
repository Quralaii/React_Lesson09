// Картинки от Workers AI: нарисовать по названию и описанию или улучшить загруженное фото.
// Здесь ничего не сохраняется: результат сначала показывают в редакторе.
import type { Category, ColorId } from '../shared/types'
import type { Env } from './env'

// Доступ открыт всем, а Workers AI расходует лимит аккаунта: ограничиваем число попыток в сутки.
export const DAILY_LIMIT = 20

const CATEGORY_EN: Record<Category, string> = {
  Напитки: 'drink',
  Бакалея: 'grocery food',
  Молочные: 'dairy product',
  Снеки: 'snack',
  'Бытовая химия': 'household cleaning product',
}

export interface Subject {
  name: string
  description?: string
  category: Category
  color?: ColorId
}

/** Занимает одну попытку из суточного лимита. false — лимит исчерпан. */
export async function takeAttempt(db: D1Database): Promise<boolean> {
  // Проверка и запись одним запросом: одновременные нажатия не проскочат лимит.
  const { meta } = await db
    .prepare(
      `INSERT INTO image_draws (created_at)
       SELECT CURRENT_TIMESTAMP
       WHERE (SELECT COUNT(*) FROM image_draws WHERE created_at >= date('now')) < ?1`,
    )
    .bind(DAILY_LIMIT)
    .run()
  return meta.changes === 1
}

function decode(image: string | undefined) {
  if (!image) throw new Error('Workers AI не вернул картинку')
  return Uint8Array.from(atob(image), (c) => c.charCodeAt(0))
}

// Модель картинок плохо понимает русский, поэтому тексты сначала переводим.
async function toEnglish(env: Env, text: string) {
  const translation = await env.AI.run('@cf/meta/m2m100-1.2b', {
    text,
    source_lang: 'ru',
    target_lang: 'en',
  })
  return 'translated_text' in translation ? (translation.translated_text ?? text) : text
}

export async function drawImage(env: Env, { name, description, category, color }: Subject) {
  // Вес и объём убираем: цифры в запросе модель рисует на упаковке.
  const plain = name.replace(/\d+([.,]\d+)?\s*(%|кг|г|мл|л|шт)(?![а-яё])/gi, '').trim()
  const english = await toEnglish(env, plain || name)
  const details = description ? ` Details: ${await toEnglish(env, description)}.` : ''

  // Описываем только то, что должно быть: от слов «без текста» модель текст как раз рисует.
  const { image } = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
    prompt:
      `Close-up product icon: ${english} (${CATEGORY_EN[category]}) in the kind of container it is usually sold in, ` +
      `the container is ${color ?? 'colorful'}.${details} Flat vector style, one single object with a blank label, ` +
      'the whole object visible, large and centered, plain pale background.',
    steps: 4,
  })
  return decode(image)
}

/** Фото должно быть меньше 512×512: уменьшает его страница перед отправкой. */
export async function enhanceImage(env: Env, photo: Blob) {
  const form = new FormData()
  form.append(
    'prompt',
    'Professional studio photo of the product from image 0. Keep the product itself exactly the same: ' +
      'same shape, colors, proportions, label and text. Change only the background to a clean plain ' +
      'light backdrop and improve the lighting. The whole product is centered.',
  )
  form.append('input_image_0', photo, 'photo.jpg')
  form.append('width', '1024')
  form.append('height', '1024')

  // FormData не отдаёт тело и границу сам по себе, поэтому заворачиваем его в Response.
  const request = new Response(form)
  const { image } = await env.AI.run('@cf/black-forest-labs/flux-2-klein-4b', {
    multipart: { body: request.body!, contentType: request.headers.get('content-type')! },
  })
  return decode(image)
}
