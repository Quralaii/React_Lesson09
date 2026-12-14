import { useEffect, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { Product } from '../../shared/types'

export function ProductRow({ product }: { product: Product }) {
  const [stock, setStock] = useState(product.stock)
  // Второе состояние — строка: заметка к товару. Начальное значение — пустая строка.
  const [note, setNote] = useState('')

  // Каждые 10 секунд остаток увеличивается на 1.
  useEffect(() => {
    // setStock(prev => ...) берёт актуальное значение, а не то, что было при запуске таймера.
    const timer = setInterval(() => setStock((prev) => prev + 1), 10_000)
    // Очистка: без неё таймеры накапливались бы.
    return () => clearInterval(timer)
  }, [])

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
