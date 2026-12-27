// Проверка картинки моделью со зрением: смотрит на результат и оценивает его.
// Нужна, потому что рисующая модель то обрежет предмет, то исказит надпись, то нарисует не то.
import type { ImageCheck } from '../shared/types'
import type { Env } from './env'

const MODEL = '@cf/google/gemma-4-26b-a4b-it'

/** Картинка проходит, если это тот товар, он виден целиком и оценка не ниже 4. */
const PASS_SCORE = 4

export interface Review {
  isProduct: boolean
  whole: boolean
  /** 1–5 */
  score: number
  problem: string
  ok: boolean
}

export interface ReviewTask {
  /** Что рисовали: название, категория, описание. */
  subject?: { name: string; category: string; description?: string }
  /** Исходное фото, если проверяем улучшенную версию. */
  original?: Uint8Array
  /** Фото найдено в интернете: фон и ракурс у него любые, смотрим, тот ли товар и хорошо ли он виден. */
  found?: boolean
}

export function dataUrl(bytes: Uint8Array, type: string) {
  let binary = ''
  // По кускам: String.fromCharCode(...bytes) на большой картинке переполняет стек.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return `data:${type};base64,${btoa(binary)}`
}

const FORMAT = `Ответь только JSON-объектом, без пояснений:
{"is_product": true или false, "whole": true или false, "score": число от 1 до 5, "problem": "короткая фраза по-русски"}
whole: товар виден целиком, край картинки ничего не обрезает.
score: качество как иконки товара. 5 — отлично: один предмет, чистый фон, нет искажений. Снижай оценку за обрезанный предмет, лишние предметы, искажённые, нечитаемые или с ошибками надписи, артефакты, не тот товар.
problem: что не так, одной короткой фразой; пустая строка, если всё хорошо.`

const FOUND_FORMAT = `Ответь только JSON-объектом, без пояснений:
{"is_product": true или false, "whole": true или false, "score": число от 1 до 5, "problem": "короткая фраза по-русски"}
whole: товар виден целиком, край картинки ничего не обрезает.
score: годится ли фото для карточки товара. 5 — отлично: один товар в упаковке или таре, как в магазине, хорошо виден, не размыт, на фото нет людей, водяных знаков и подписей. Если товар показан без упаковки (напиток в стакане, еда на тарелке, готовое блюдо), оценка не выше 3. Снижай оценку за лишние предметы, людей, сложный фон, размытость, водяные знаки, схему или логотип вместо товара.
problem: что не так, одной короткой фразой; пустая строка, если всё хорошо.`

function promptFor({ subject, original, found }: ReviewTask) {
  if (original) {
    return `Ты проверяешь улучшенное фото товара. Первая картинка — исходное фото, вторая — улучшенная версия.
is_product: на второй картинке тот же товар, что на первой (форма, цвет, надпись на упаковке).
${FORMAT}`
  }
  const about = subject
    ? `Товар: «${subject.name}», категория «${subject.category}»${subject.description ? `, описание: ${subject.description}` : ''}.`
    : ''
  if (found) {
    return `Ты выбираешь фото для карточки товара в магазине. Фото найдено в интернете. ${about}
is_product: на фото тот же вид товара (марка, упаковка и объём могут быть другими), а не другой предмет, не блюдо из него, не человек, не здание, не схема.
${FOUND_FORMAT}`
  }
  return `Ты проверяешь картинку для карточки товара в магазине. ${about}
is_product: на картинке именно этот товар, а не другой предмет.
${FORMAT}`
}

/** Достаёт JSON из ответа модели и проверяет поля: модели доверять нельзя. */
function parseReview(text: string): Review | null {
  const json = text.match(/\{[\s\S]*\}/)?.[0]
  if (!json) return null
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(json) as Record<string, unknown>
  } catch {
    return null
  }
  const { is_product, whole, score, problem } = raw
  if (typeof is_product !== 'boolean' || typeof whole !== 'boolean') return null
  if (typeof score !== 'number' || !Number.isFinite(score)) return null
  const clamped = Math.min(5, Math.max(1, Math.round(score)))
  return {
    isProduct: is_product,
    whole,
    score: clamped,
    problem: typeof problem === 'string' ? problem.trim().slice(0, 200) : '',
    ok: is_product && whole && clamped >= PASS_SCORE,
  }
}

/** Оценивает картинку. null — проверить не удалось: это не повод терять картинку. */
export async function reviewImage(
  env: Env,
  image: Uint8Array,
  imageType: string,
  task: ReviewTask,
): Promise<Review | null> {
  try {
    const images = [task.original && dataUrl(task.original, 'image/jpeg'), dataUrl(image, imageType)]
    const out = (await env.AI.run(MODEL, {
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: promptFor(task) },
            ...images
              .filter((url): url is string => !!url)
              .map((url) => ({ type: 'image_url' as const, image_url: { url } })),
          ],
        },
      ],
      chat_template_kwargs: { enable_thinking: false },
      max_completion_tokens: 200,
      temperature: 0,
    })) as ChatCompletionsOutput
    return parseReview(out.choices[0]?.message?.content ?? '')
  } catch (e) {
    console.error('Проверка картинки не удалась:', e)
    return null
  }
}

/** Что показываем в редакторе. */
export function toCheck(best: Review | null, tries: number): ImageCheck {
  if (!best) return { verdict: 'skipped', tries }
  return {
    verdict: best.ok ? 'ok' : 'weak',
    score: best.score,
    tries,
    ...(best.problem && { note: best.problem }),
  }
}

/** Чем выше число, тем лучше картинка: подходящий товар важнее красоты. */
export function rank(r: Review | null) {
  return r ? (r.ok ? 1000 : 0) + (r.isProduct ? 100 : 0) + (r.whole ? 10 : 0) + r.score : 0
}

/** Результат проверки в заголовках ответа. Заметка по-русски, поэтому закодирована. */
export function checkHeaders(check: ImageCheck): Record<string, string> {
  return {
    'X-Image-Verdict': check.verdict,
    'X-Image-Tries': String(check.tries),
    ...(check.score !== undefined && { 'X-Image-Score': String(check.score) }),
    ...(check.note && { 'X-Image-Note': encodeURIComponent(check.note) }),
  }
}
