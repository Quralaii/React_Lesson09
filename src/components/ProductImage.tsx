import { Package } from 'lucide-react'
import { useState } from 'react'

import type { Product } from '../../shared/types'

/** Картинка товара из KV. Если её нет (новый товар), показываем значок коробки. */
export function ProductImage({ product }: { product: Product }) {
  const [failed, setFailed] = useState(false)

  if (failed) {
    return (
      <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-md">
        <Package className="size-5" />
      </div>
    )
  }

  return (
    <img
      src={`/api/images/${product.id}`}
      // Название товара написано рядом, поэтому картинка декоративная.
      alt=""
      loading="lazy"
      className="size-10 shrink-0 rounded-md"
      onError={() => setFailed(true)}
    />
  )
}
