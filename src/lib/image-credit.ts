import type { ImageCredit } from '../../shared/types'

/** Подпись приходит в заголовке X-Image-Credit: JSON, закодированный для заголовка. */
export function readCredit(headers: Headers): ImageCredit | null {
  const raw = headers.get('X-Image-Credit')
  if (!raw) return null
  try {
    const { file, author, license, edited } = JSON.parse(decodeURIComponent(raw)) as Record<string, unknown>
    if (typeof file !== 'string' || !file) return null
    return {
      file,
      ...(typeof author === 'string' && author && { author }),
      ...(typeof license === 'string' && license && { license }),
      ...(edited === true && { edited: true }),
    }
  } catch {
    return null
  }
}
