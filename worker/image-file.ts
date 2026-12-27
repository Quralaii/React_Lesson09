// Проверка присланных картинок: тип определяем по первым байтам, а не по названию файла.

import { FOUND_IMAGE_NAME } from '../shared/types'

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp'

export function sniffImage(bytes: Uint8Array): ImageType | null {
  const starts = (at: number, ...signature: number[]) =>
    signature.every((byte, i) => bytes[at + i] === byte)

  if (starts(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png'
  // RIFF....WEBP
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  return null
}

/** Картинка из формы или null, если это не файл, он слишком велик или это не фото (SVG не берём). */
export async function readImage(value: unknown) {
  if (!(value instanceof Blob) || value.size === 0 || value.size > MAX_IMAGE_BYTES) return null
  const bytes = new Uint8Array(await value.arrayBuffer())
  const type = sniffImage(bytes)
  // Имя файла говорит, что фото нашли в интернете.
  return type ? { bytes, type, found: value instanceof File && value.name === FOUND_IMAGE_NAME } : null
}
