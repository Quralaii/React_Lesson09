import { useState } from 'react'
import { Link } from 'react-router'

import { ProductImage } from '@/components/ProductImage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Product } from '../../shared/types'

interface ProductRowProps {
  product: Product
  /** Остаток приходит от родителя: он хранится в одном месте (useWarehouse). */
  stock: number
  /** Просит родителя изменить остаток на delta. */
  changeStock: (delta: number) => void
}

export function ProductRow({ product, stock, changeStock }: ProductRowProps) {
  // Своё состояние строки — только заметка. Начальное значение — пустая строка.
  const [note, setNote] = useState('')

  return (
    <div className="flex items-center justify-between gap-3 border-b py-2 last:border-b-0">
      <ProductImage product={product} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link to={`/product/${product.id}`} className="truncate text-sm font-medium">
            {product.name}
          </Link>
          {stock < product.minStock && <Badge variant="destructive">Мало</Badge>}
        </div>
        <div className="text-muted-foreground text-xs">{product.category}</div>
        {product.description && <div className="text-xs">{product.description}</div>}
        <Input
          className="mt-1 h-7 w-56 max-w-full text-xs"
          placeholder="Заметка"
          aria-label={`Заметка: ${product.name}`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {note && <div className="mt-1 text-xs">Заметка: {note}</div>}
      </div>
      <div className="flex items-center gap-2">
        <span className="w-16 text-center text-sm tabular-nums">
          {stock} {product.unit}
        </span>
        <Button
          size="sm"
          variant="outline"
          aria-label={`Уменьшить остаток на 1: ${product.name}`}
          disabled={stock === 0}
          onClick={() => changeStock(-1)}
        >
          -1
        </Button>
        <Button
          size="sm"
          variant="outline"
          aria-label={`Увеличить остаток на 1: ${product.name}`}
          onClick={() => changeStock(1)}
        >
          +1
        </Button>
        <Button
          size="sm"
          variant="outline"
          aria-label={`Увеличить остаток на 2: ${product.name}`}
          onClick={() => changeStock(2)}
        >
          +2
        </Button>
      </div>
    </div>
  )
}
