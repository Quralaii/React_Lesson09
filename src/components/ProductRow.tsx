import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Product } from '../../shared/types'

export function ProductRow({ product }: { product: Product }) {
  const [stock, setStock] = useState(product.stock)

  function changeStock(delta: number) {
    // Остаток не уходит ниже нуля.
    const next = Math.max(0, stock + delta)
    setStock(next)
    console.log(product.name, next)
  }

  return (
    <div className="flex items-center justify-between gap-3 border-b py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{product.name}</span>
          {stock < product.minStock && <Badge variant="destructive">Мало</Badge>}
        </div>
        <div className="text-muted-foreground text-xs">{product.category}</div>
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="icon-sm"
          variant="outline"
          aria-label={`Уменьшить остаток: ${product.name}`}
          disabled={stock === 0}
          onClick={() => changeStock(-1)}
        >
          -1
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
          +1
          <Plus className="size-4" />
        </Button>
        <Button
          size="icon-sm"
          variant="outline"
          aria-label={`Увеличить остаток: ${product.name}`}
          onClick={() => changeStock(2)}
        >
          +2
          <Plus className="size-4" />
        </Button>
      </div>
    </div>
  )
}
