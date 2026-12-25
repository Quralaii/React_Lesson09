// Рисует картинку нового товара через Workers AI и кладёт её в KV под id товара.
import type { Category, ColorId } from '../shared/types'
import type { Env } from './env'

// Доступ открыт всем, а Workers AI расходует лимит аккаунта: ограничиваем число картинок в сутки.
const DAILY_LIMIT = 20
const TIMEOUT_MS = 25_000

const CATEGORY_EN: Record<Category, string> = {
  Напитки: 'drink',
  Бакалея: 'grocery food',
  Молочные: 'dairy product',
  Снеки: 'snack',
  'Бытовая химия': 'household cleaning product',
}

interface Subject {
  name: string
  category: Category
  color?: ColorId
}

async function draw(env: Env, id: string, { name, category, color }: Subject) {
  // Вес и объём убираем: цифры в запросе модель рисует на упаковке.
  const plain = name.replace(/\d+([.,]\d+)?\s*(%|кг|г|мл|л|шт)(?![а-яё])/gi, '').trim()
  // Модель картинок плохо понимает русский, поэтому название сначала переводим.
  const translation = await env.AI.run('@cf/meta/m2m100-1.2b', {
    text: plain || name,
    source_lang: 'ru',
    target_lang: 'en',
  })
  const english = 'translated_text' in translation ? translation.translated_text : name

  // Описываем только то, что должно быть: от слов «без текста» модель текст как раз рисует.
  const { image } = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
    prompt:
      `Close-up product icon: ${english} (${CATEGORY_EN[category]}) in the kind of container it is usually sold in, ` +
      `the container is ${color ?? 'colorful'}. Flat vector style, one single object with a blank label, ` +
      'the whole object visible, large and centered, plain pale background.',
    steps: 4,
  })
  if (!image) throw new Error('Workers AI не вернул картинку')

  const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0))
  await env.PRODUCT_IMAGES.put(id, bytes, { metadata: { type: 'image/jpeg' } })
}

/** true, если картинка нарисована. Ошибка или долгий ответ не мешают сохранить товар. */
export async function generateImage(env: Env, key: string, subject: Subject): Promise<boolean> {
  try {
    const today = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM image_draws WHERE created_at >= date('now')",
    ).first<{ n: number }>()
    if ((today?.n ?? 0) >= DAILY_LIMIT) return false
    // Попытку считаем заранее: неудачный запрос тоже расходует лимит.
    await env.DB.prepare('INSERT INTO image_draws DEFAULT VALUES').run()

    await Promise.race([
      draw(env, key, subject),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)),
    ])
    return true
  } catch (e) {
    console.error('Картинка не нарисована:', e)
    return false
  }
}
