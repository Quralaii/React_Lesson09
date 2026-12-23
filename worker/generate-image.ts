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

/** Ошибка или долгий ответ не мешают добавить товар: он останется со значком вместо картинки. */
export async function generateImage(env: Env, id: string, subject: Subject): Promise<void> {
  try {
    const today = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM products WHERE created_at >= date('now')",
    ).first<{ n: number }>()
    if ((today?.n ?? 0) >= DAILY_LIMIT) return

    await Promise.race([
      draw(env, id, subject),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)),
    ])
  } catch (e) {
    console.error('Картинка не нарисована:', e)
  }
}
