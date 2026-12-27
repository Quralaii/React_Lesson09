// Картинки от Workers AI: нарисовать по названию и описанию или улучшить загруженное фото.
// Здесь ничего не сохраняется: результат сначала показывают в редакторе.
import type { Category, ColorId, ImageCheck } from '../shared/types'
import type { Env } from './env'
import { rank, type Review, reviewImage, toCheck } from './image-review'
import { sniffImage } from './image-file'

// Сколько раз рисуем, если проверяющая модель забраковала картинку. Попытки в суточный лимит не входят.
const DRAW_TRIES = 3
const ENHANCE_TRIES = 2

// Доступ открыт всем, а Workers AI расходует лимит аккаунта: ограничиваем число попыток в сутки.
export const DAILY_LIMIT = 20
// Оценка готовой картинки дешевле рисования: такие обращения идут в тот же счётчик, но до большего порога.
export const CHECK_LIMIT = 60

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
export async function takeAttempt(db: D1Database, limit = DAILY_LIMIT): Promise<boolean> {
  // Проверка и запись одним запросом: одновременные нажатия не проскочат лимит.
  const { meta } = await db
    .prepare(
      `INSERT INTO image_draws (created_at)
       SELECT CURRENT_TIMESTAMP
       WHERE (SELECT COUNT(*) FROM image_draws WHERE created_at >= date('now')) < ?1`,
    )
    .bind(limit)
    .run()
  return meta.changes === 1
}

function decode(image: string | undefined) {
  if (!image) throw new Error('Workers AI не вернул картинку')
  return Uint8Array.from(atob(image), (c) => c.charCodeAt(0))
}

// Модель картинок плохо понимает русский, поэтому тексты сначала переводим.
export async function toEnglish(env: Env, text: string) {
  const translation = await env.AI.run('@cf/meta/m2m100-1.2b', {
    text,
    source_lang: 'ru',
    target_lang: 'en',
  })
  return 'translated_text' in translation ? (translation.translated_text ?? text) : text
}

// Вес и объём убираем: цифры в запросе модель рисует на упаковке.
export const withoutWeight = (name: string) =>
  name.replace(/\d+([.,]\d+)?\s*(%|кг|г|мл|л|шт)(?![а-яё])/gi, '').trim() || name

/** Gemma описывает упаковку товара по-английски: так рисующая модель понимает запрос точнее, чем по переводу. */
async function describeProduct(env: Env, { name, description, category, color }: Subject) {
  try {
    const out = (await env.AI.run('@cf/google/gemma-4-26b-a4b-it', {
      messages: [
        {
          role: 'user',
          content:
            'Ты помогаешь художнику нарисовать иконку упаковки товара из магазина.\n' +
            `Название: «${withoutWeight(name)}». Категория: ${category}.` +
            `${description ? ` Описание: ${description}.` : ''}` +
            `${color ? ` Цвет упаковки: ${color}.` : ''}\n` +
            'Ответь одной фразой по-английски, 12–25 слов: что это за товар, в какой упаковке его продают ' +
            '(стакан с крышкой, банка, бутылка, пакет, коробка), какого она цвета и какая картинка нарисована на упаковке ' +
            '(например, цветок ванили или ягода). На упаковке только картинка, без слов и букв. Без марок и цифр. ' +
            'Только эта фраза, без кавычек и пояснений.',
        },
      ],
      chat_template_kwargs: { enable_thinking: false },
      max_completion_tokens: 120,
      temperature: 0.3,
    })) as ChatCompletionsOutput
    const text = out.choices[0]?.message?.content?.trim().replace(/^["«]|["»]$/g, '')
    if (text && text.length >= 10 && text.length <= 400) return text
  } catch (e) {
    console.error('Описание товара не получилось, берём перевод:', e)
  }
  // Запасной путь: перевод названия и описания.
  const english = await toEnglish(env, withoutWeight(name))
  const details = description ? ` Details: ${await toEnglish(env, description)}.` : ''
  return `${english} (${CATEGORY_EN[category]}) in the kind of container it is usually sold in, the container is ${color ?? 'colorful'}.${details}`
}

/** Одна попытка нарисовать. `retry` — номер повтора: после неудачи просим больше свободного места вокруг предмета. */
async function drawOnce(env: Env, description: string, retry: number) {
  const margins = retry > 0 ? ' Small object in the middle of the frame with very wide empty margins on all sides.' : ''
  // Описываем только то, что должно быть: от слов «без текста» модель текст как раз рисует.
  const { image } = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
    prompt:
      `Flat vector product icon: ${description} One single object, the whole object fully visible, ` +
      `centered, plain pale background.${margins}`,
    steps: 4,
  })
  return decode(image)
}

export interface Checked {
  bytes: Uint8Array
  check: ImageCheck
}

/** Рисует, проверяет моделью со зрением и при неудаче рисует заново. Возвращает лучшую из попыток. */
export async function drawImage(env: Env, subject: Subject): Promise<Checked> {
  const description = await describeProduct(env, subject)
  const task = { subject: { name: subject.name, category: subject.category, description: subject.description } }
  let best: { bytes: Uint8Array; review: Review | null } | null = null
  let lastError: unknown
  let tries = 0

  for (let retry = 0; retry < DRAW_TRIES; retry++) {
    let bytes: Uint8Array
    try {
      bytes = await drawOnce(env, description, retry)
      tries++
    } catch (e) {
      // Фильтр модели срабатывает и по ошибке: повтор часто проходит.
      lastError = e
      continue
    }
    const review = await reviewImage(env, bytes, sniffImage(bytes) ?? 'image/jpeg', task)
    if (!best || rank(review) > rank(best.review)) best = { bytes, review }
    // Проверить не удалось: повторять вслепую смысла нет.
    if (!review || review.ok) break
  }

  if (!best) throw lastError ?? new Error('Workers AI не вернул картинку')
  return { bytes: best.bytes, check: toCheck(best.review, tries) }
}

/** Фото должно быть меньше 512×512: уменьшает его страница перед отправкой. */
async function enhanceOnce(env: Env, photo: Blob) {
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

/** Улучшает фото, сверяет с исходным моделью со зрением и при неудаче пробует ещё раз. */
export async function enhanceImage(env: Env, photo: Blob): Promise<Checked> {
  const original = new Uint8Array(await photo.arrayBuffer())
  let best: { bytes: Uint8Array; review: Review | null } | null = null
  let lastError: unknown
  let tries = 0

  for (let i = 0; i < ENHANCE_TRIES; i++) {
    let bytes: Uint8Array
    try {
      bytes = await enhanceOnce(env, photo)
      tries++
    } catch (e) {
      lastError = e
      continue
    }
    const review = await reviewImage(env, bytes, sniffImage(bytes) ?? 'image/jpeg', { original })
    if (!best || rank(review) > rank(best.review)) best = { bytes, review }
    if (!review || review.ok) break
  }

  if (!best) throw lastError ?? new Error('Workers AI не вернул картинку')
  return { bytes: best.bytes, check: toCheck(best.review, tries) }
}
