import { Minus, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import type { Product } from '../../shared/types'

export function ProductRow({ product }: { product: Product }) {
  // Остаток хранится в обычной переменной, а не в состоянии React.
  let stock = product.stock

  function changeStock(delta: number) {
    stock += delta
    console.log(product.name, stock)
  }

  return (
    <div className="flex items-center justify-between gap-3 border-b py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="truncate text-sm font-medium">{product.name}</div>
        <div className="text-muted-foreground text-xs">{product.category}</div>
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="icon-sm"
          variant="outline"
          aria-label={`Уменьшить остаток: ${product.name}`}
          onClick={() => changeStock(-1)}
        >
          <Minus className="size-4" />
        </Button>
        <span className="w-16 text-center text-sm tabular-nums">
          {stock} {product.unit}
        </span>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label={`Увеличить остаток: ${product.name}`}
          onClick={() => changeStock(1)}
        >
          <Plus className="size-4" />
        </Button>
      </div>
    </div>
  )
}
