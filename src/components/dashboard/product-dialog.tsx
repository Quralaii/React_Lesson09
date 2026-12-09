import { Plus } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { NewProduct } from '@/hooks/use-warehouse'
import { CATEGORIES, type Category } from '../../../shared/types'

const categoryItems = CATEGORIES.map((c) => ({ value: c, label: c }))

function Field({
  label,
  id,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string
  id: string
  value: string
  onChange: (v: string) => void
  type?: string
  placeholder?: string
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        min={type === 'number' ? 0 : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

function ProductForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (p: NewProduct) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState<Category>(CATEGORIES[0])
  const [unit, setUnit] = useState('шт')
  const [price, setPrice] = useState('')
  const [cost, setCost] = useState('')
  const [stock, setStock] = useState('0')
  const [minStock, setMinStock] = useState('10')
  const [expiryDate, setExpiryDate] = useState('')

  const nums = [price, cost, stock, minStock].map(Number)
  const valid =
    name.trim() !== '' &&
    unit.trim() !== '' &&
    price !== '' &&
    cost !== '' &&
    nums.every((n) => Number.isFinite(n) && n >= 0)

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        onSubmit({
          name: name.trim(),
          category,
          unit: unit.trim(),
          price: Number(price),
          cost: Number(cost),
          stock: Math.floor(Number(stock)),
          minStock: Math.floor(Number(minStock)),
          ...(expiryDate && { expiryDate }),
        })
      }}
    >
      <DialogHeader>
        <DialogTitle>Новый товар</DialogTitle>
        <DialogDescription>Артикул (SKU) присваивается автоматически.</DialogDescription>
      </DialogHeader>

      <Field label="Название" id="p-name" value={name} onChange={setName} placeholder="Например: Йогурт 125 г" />

      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-2">
          <Label>Категория</Label>
          <Select
            items={categoryItems}
            value={category}
            onValueChange={(v) => v && setCategory(v as Category)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categoryItems.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Field label="Ед. измерения" id="p-unit" value={unit} onChange={setUnit} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Цена продажи" id="p-price" type="number" value={price} onChange={setPrice} />
        <Field label="Закупочная цена" id="p-cost" type="number" value={cost} onChange={setCost} />
        <Field label="Начальный остаток" id="p-stock" type="number" value={stock} onChange={setStock} />
        <Field label="Минимальный остаток" id="p-min" type="number" value={minStock} onChange={setMinStock} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="p-expiry">Срок годности (необязательно)</Label>
        <Input
          id="p-expiry"
          type="date"
          value={expiryDate}
          onChange={(e) => setExpiryDate(e.target.value)}
        />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" disabled={!valid}>
          Добавить
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AddProductDialog({ onAdd }: { onAdd: (p: NewProduct) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus className="size-4" />
        Добавить товар
      </DialogTrigger>
      <DialogContent>
        {/* ProductForm монтируется только при открытом диалоге, поэтому форма всегда чистая */}
        <ProductForm
          onSubmit={(p) => {
            onAdd(p)
            setOpen(false)
          }}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
