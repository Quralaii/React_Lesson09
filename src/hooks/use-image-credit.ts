import { useEffect, useState } from 'react'

import { readCredit } from '@/lib/image-credit'
import type { ImageCredit, Product } from '../../shared/types'

/** Подпись к картинке товара (автор, лицензия), если её взяли из интернета. Лежит в заголовках ответа с картинкой. */
export function useImageCredit(product?: Product): ImageCredit | null {
  const url = product?.imageVersion ? `/api/images/${product.id}.${product.imageVersion}` : null
  const [loaded, setLoaded] = useState<{ url: string; credit: ImageCredit | null } | null>(null)

  useEffect(() => {
    if (!url) return
    let cancelled = false
    fetch(url)
      .then((res) => {
        if (!cancelled) setLoaded({ url, credit: readCredit(res.headers) })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [url])

  return loaded && loaded.url === url ? loaded.credit : null
}
