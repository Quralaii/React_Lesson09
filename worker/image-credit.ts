// Подпись к картинке из интернета: автор, лицензия и файл на Wikimedia Commons.
// Лежит в метаданных ключа KV рядом с картинкой, поэтому заменили картинку — подпись исчезла вместе с ней.
import type { ImageCredit } from '../shared/types'

// Метаданные ключа KV — не больше 1024 байт вместе с типом картинки и оценкой, поэтому подпись короткая.
const MAX_FILE = 120
const MAX_AUTHOR = 80
const MAX_LICENSE = 40
const MAX_METADATA_BYTES = 1000

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** Автора Commons отдаёт кусочком HTML со ссылкой: оставляем только текст. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (whole, code: string) => {
      if (code[0] === '#') {
        const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
        return n > 31 && n < 0x10ffff ? String.fromCodePoint(n) : ' '
      }
      return ENTITIES[code.toLowerCase()] ?? whole
    })
    .replace(/\s+/g, ' ')
    .trim()
}

const text = (value: unknown, max: number) => {
  if (typeof value !== 'string') return undefined
  const clean = plainText(value).slice(0, max)
  return clean || undefined
}

/** Подпись, присланная формой: проверяем и обрезаем. Ссылку на страницу файла строит commonsUrl. */
export function parseCredit(raw: unknown): ImageCredit | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const { file, author, license, edited } = raw as Record<string, unknown>
  // Без имени файла ссылки нет, а значит, и подписи.
  if (typeof file !== 'string' || file.trim() === '' || file.length > MAX_FILE) return undefined
  const a = text(author, MAX_AUTHOR)
  const l = text(license, MAX_LICENSE)
  return {
    file: file.trim(),
    ...(a && { author: a }),
    ...(l && { license: l }),
    ...(edited === true && { edited: true }),
  }
}

/** Подпись из ответа Commons: автор приходит HTML-кусочком. */
export function creditFromCommons(file: string, artist?: string, license?: string): ImageCredit {
  return {
    file: file.slice(0, MAX_FILE),
    ...(text(artist, MAX_AUTHOR) && { author: text(artist, MAX_AUTHOR) }),
    ...(text(license, MAX_LICENSE) && { license: text(license, MAX_LICENSE) }),
  }
}

/** Метаданные KV: если не влезли в лимит, автора отбрасываем первым (файл и лицензия важнее). */
export function fitMetadata<T extends { credit?: ImageCredit }>(meta: T): T {
  const size = (m: T) => new TextEncoder().encode(JSON.stringify(m)).length
  if (!meta.credit || size(meta) <= MAX_METADATA_BYTES) return meta
  const { author: _author, ...rest } = meta.credit
  return { ...meta, credit: rest }
}

/** Подпись в заголовках ответа: по-русски и с чужими именами, поэтому закодирована. */
export function creditHeaders(credit: ImageCredit | undefined): Record<string, string> {
  return credit ? { 'X-Image-Credit': encodeURIComponent(JSON.stringify(credit)) } : {}
}
