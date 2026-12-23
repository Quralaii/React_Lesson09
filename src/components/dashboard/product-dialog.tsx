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
import type { NewProduct } from '@/hooks/use-warehouse'
import { CATEGORIES, type Category, type ColorId } from '../../../shared/types'
import { ColorPicker } from './color-picker'
import { FilterSelect, type Option } from './filter-select'
import { FormField } from './form-field'

const categoryOptions: Option<Category>[] = CATEGORIES.map((c) => ({ value: c, label: c }))

/** Контролируемое текстовое/числовое поле: FormField (подпись) + Input как `children`. */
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
    <FormField label={label} htmlFor={id}>
      <Input
        id={id}
        type={type}
        min={type === 'number' ? 0 : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  )
}

function ProductForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (p: NewProduct) => Promise<boolean>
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
  const [color, setColor] = useState<ColorId>('blue')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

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
      onSubmit={async (e) => {
        e.preventDefault()
        if (!valid || saving) return
        setSaving(true)
        setFailed(false)
        const ok = await onSubmit({
          name: name.trim(),
          category,
          unit: unit.trim(),
          price: Number(price),
          cost: Number(cost),
          stock: Math.floor(Number(stock)),
          minStock: Math.floor(Number(minStock)),
          ...(expiryDate && { expiryDate }),
          color,
        })
        // При успехе диалог закрывается, при ошибке форма остаётся заполненной.
        if (!ok) {
          setSaving(false)
          setFailed(true)
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>Новый товар</DialogTitle>
        <DialogDescription>
          Артикул (SKU) присваивается автоматически, картинку нарисует Workers AI.
        </DialogDescription>
      </DialogHeader>

      <Field label="Название" id="p-name" value={name} onChange={setName} placeholder="Например: Йогурт 125 г" />

      <div className="grid grid-cols-2 gap-3">
        <FormField label="Категория">
          <FilterSelect
            value={category}
            onChange={setCategory}
            options={categoryOptions}
            className="w-full"
          />
        </FormField>
        <Field label="Ед. измерения" id="p-unit" value={unit} onChange={setUnit} />
      </div>

      <FormField label="Цвет упаковки">
        <ColorPicker value={color} onChange={setColor} />
      </FormField>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Цена продажи" id="p-price" type="number" value={price} onChange={setPrice} />
        <Field label="Закупочная цена" id="p-cost" type="number" value={cost} onChange={setCost} />
        <Field label="Начальный остаток" id="p-stock" type="number" value={stock} onChange={setStock} />
        <Field label="Минимальный остаток" id="p-min" type="number" value={minStock} onChange={setMinStock} />
      </div>

      <FormField label="Срок годности (необязательно)" htmlFor="p-expiry">
        <Input
          id="p-expiry"
          type="date"
          value={expiryDate}
          onChange={(e) => setExpiryDate(e.target.value)}
        />
      </FormField>

      {failed && (
        <p role="alert" className="text-destructive text-sm">
          Не удалось сохранить товар. Проверьте поля и связь, затем попробуйте ещё раз.
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" disabled={!valid || saving}>
          {saving ? 'Рисую картинку…' : 'Добавить'}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AddProductDialog({ onAdd }: { onAdd: (p: NewProduct) => Promise<boolean> }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus className="size-4" />
        Добавить товар
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto">
        {/* ProductForm монтируется только при открытом диалоге, поэтому форма всегда чистая */}
        <ProductForm
          onSubmit={async (p) => {
            const ok = await onAdd(p)
            if (ok) setOpen(false)
            return ok
          }}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
