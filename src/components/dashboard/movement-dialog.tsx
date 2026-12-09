import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { num } from '@/lib/format'
import type { MovementType, Product } from '../../../shared/types'

interface Props {
  product: Product | null
  type: MovementType
  onClose: () => void
  onSubmit: (product: Product, type: MovementType, qty: number, note: string) => void
}

// Родитель задаёт `key`, поэтому состояние формы сбрасывается при каждом открытии.
export function MovementDialog({ product, type, onClose, onSubmit }: Props) {
  const [qty, setQty] = useState('')
  const [note, setNote] = useState('')

  const value = Number(qty)
  const tooMuch = type === 'out' && product !== null && value > product.stock
  const valid = Number.isInteger(value) && value > 0 && !tooMuch

  return (
    <Dialog open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (product && valid) {
              onSubmit(product, type, value, note)
              onClose()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{type === 'in' ? 'Приход товара' : 'Расход товара'}</DialogTitle>
            <DialogDescription>
              {product?.name} · сейчас на складе: {product ? num(product.stock) : 0} {product?.unit}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="qty">Количество, {product?.unit}</Label>
            <Input
              id="qty"
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              autoFocus
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
            {tooMuch && (
              <p className="text-destructive text-xs">Нельзя списать больше, чем есть на складе.</p>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="note">Комментарий</Label>
            <Input
              id="note"
              placeholder={type === 'in' ? 'Например: поставка' : 'Например: продажа'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Отмена
            </Button>
            <Button type="submit" disabled={!valid}>
              {type === 'in' ? 'Оприходовать' : 'Списать'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
