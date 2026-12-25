/** Уменьшает картинку так, чтобы длинная сторона не превышала maxSide, и переводит в JPEG. */
export async function resizeImage(source: Blob, maxSide: number): Promise<Blob> {
  // Поворот снимка с телефона (EXIF) браузер учитывает сам.
  const bitmap = await createImageBitmap(source)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))

  const context = canvas.getContext('2d')!
  // Прозрачные места в JPEG стали бы чёрными.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Не удалось обработать картинку'))),
      'image/jpeg',
      0.9,
    )
  })
}
