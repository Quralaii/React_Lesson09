import { Package } from 'lucide-react'
import { useState } from 'react'

import type { Product } from '../../shared/types'

/** Картинка товара из KV. Если её нет (новый товар), показываем значок коробки. */
export function ProductImage({ product, size = 'size-10' }: { product: Product; size?: string }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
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
      src={`/api/images/${product.id}`}
      // Название товара написано рядом, поэтому картинка декоративная.
      alt=""
      loading="lazy"
      className={`${size} shrink-0 rounded-md`}
      onError={() => setFailed(true)}
    />
  )
}
