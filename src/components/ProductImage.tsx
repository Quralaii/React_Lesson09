import { Package } from 'lucide-react'
import { useState } from 'react'

import type { Product } from '../../shared/types'

/** Картинка товара из KV. Если её нет (новый товар), показываем значок коробки. */
export function ProductImage({ product, size = 'size-10' }: { product: Product; size?: string }) {
  const version = product.imageVersion ? `.${product.imageVersion}` : ''
  const src = `/api/images/${product.id}${version}`
  // Запоминаем адрес, который не загрузился: после перерисовки адрес будет другим.
  const [failed, setFailed] = useState<string | null>(null)

  if (failed === src) {
    return (
      <div
        className={`bg-muted text-muted-foreground flex ${size} shrink-0 items-center justify-center rounded-md`}
      >
        <Package className="size-4" />
      </div>
    )
  }

  return (
    <img
      src={src}
      // Название товара написано рядом, поэтому картинка декоративная.
      alt=""
      loading="lazy"
      className={`${size} shrink-0 rounded-md object-contain`}
      onError={() => setFailed(src)}
    />
  )
}
