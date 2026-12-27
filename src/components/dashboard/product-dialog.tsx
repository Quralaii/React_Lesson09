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
import type { ImageUpload, NewProduct, ProductChanges } from '@/hooks/use-warehouse'
import { CATEGORIES, type Category, type ColorId, type Product } from '../../../shared/types'
import { ColorPicker } from './color-picker'
import { FilterSelect, type Option } from './filter-select'
import { FormField } from './form-field'
import { ImagePicker, type ImageDraft } from './image-picker'

const categoryOptions: Option<Category>[] = CATEGORIES.map((c) => ({ value: c, label: c }))
const CONTENT_CLASS = 'max-h-[calc(100svh-2rem)] overflow-y-auto'

/** Контролируемое текстовое/числовое поле: FormField (подпись и подсказка) + Input. */
function Field({
  label,
  id,
  value,
  onChange,
  error,
  type = 'text',
  placeholder,
}: {
  label: string
  id: string
  value: string
  onChange: (v: string) => void
  error?: string
  type?: string
  placeholder?: string
}) {
  return (
    <FormField label={label} htmlFor={id} error={error}>
      <Input
        id={id}
        type={type}
        min={type === 'number' ? 0 : undefined}
        placeholder={placeholder}
        value={value}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </FormField>
  )
}

/** Подсказка для числового поля или undefined, если всё верно. */
function numberError(value: string, negative: string, whole = false) {
  if (value.trim() === '') return 'Заполните поле'
  const n = Number(value)
  if (!Number.isFinite(n)) return 'Введите число'
  if (n < 0) return negative
  if (whole && !Number.isInteger(n)) return 'Нужно целое число'
  return undefined
}

/** Одна форма для добавления и изменения: без `product` она добавляет новый товар. */
function ProductForm({
  product,
  onSubmit,
  onCancel,
}: {
  product?: Product
  onSubmit: (p: NewProduct, image?: ImageUpload) => Promise<boolean>
  onCancel: () => void
}) {
  const [name, setName] = useState(product?.name ?? '')
  const [description, setDescription] = useState(product?.description ?? '')
  const [category, setCategory] = useState<Category>(product?.category ?? CATEGORIES[0])
  const [unit, setUnit] = useState(product?.unit ?? 'шт')
  const [price, setPrice] = useState(String(product?.price ?? ''))
  const [cost, setCost] = useState(String(product?.cost ?? ''))
  const [stock, setStock] = useState(String(product?.stock ?? 0))
  const [minStock, setMinStock] = useState(String(product?.minStock ?? 10))
  const [expiryDate, setExpiryDate] = useState(product?.expiryDate ?? '')
  // У новых товаров цвет выбран сразу, у старых без цвета — не выбран.
  const [color, setColor] = useState<ColorId | undefined>(product ? product.color : 'blue')
  const [saving, setSaving] = useState(false)
  // Картинка живёт здесь, пока не нажали «Сохранить».
  const [image, setImage] = useState<ImageDraft | null>(null)
  const [drawing, setDrawing] = useState(false)
  const [failed, setFailed] = useState(false)
  // Подсказки показываем у изменённых полей, а после попытки сохранить — у всех.
  const [touched, setTouched] = useState<string[]>([])
  const [submitted, setSubmitted] = useState(false)

  const errors = {
    name: name.trim() === '' ? 'Введите название' : undefined,
    unit: unit.trim() === '' ? 'Укажите единицу измерения' : undefined,
    price: numberError(price, 'Цена не может быть отрицательной'),
    cost: numberError(cost, 'Цена не может быть отрицательной'),
    stock: numberError(stock, 'Остаток не может быть отрицательным', true),
    minStock: numberError(minStock, 'Минимум не может быть отрицательным', true),
  }

  function field(key: keyof typeof errors, set: (v: string) => void) {
    return {
      error: submitted || touched.includes(key) ? errors[key] : undefined,
      onChange: (v: string) => {
        set(v)
        setTouched((prev) => (prev.includes(key) ? prev : [...prev, key]))
      },
    }
  }

  return (
    <form
      className="grid gap-4"
      // Свои подсказки рядом с полями вместо всплывающих окон браузера.
      noValidate
      onSubmit={async (e) => {
        e.preventDefault()
        if (saving || drawing) return
        setSubmitted(true)
        if (Object.values(errors).some(Boolean)) return
        setSaving(true)
        setFailed(false)
        const fields: NewProduct = {
          name: name.trim(),
          description: description.trim(),
          category,
          unit: unit.trim(),
          price: Number(price),
          cost: Number(cost),
          stock: Number(stock),
          minStock: Number(minStock),
          ...(expiryDate && { expiryDate }),
          ...(color && { color }),
        }
        const ok = await onSubmit(fields, image ?? undefined)
        // При успехе диалог закрывается, при ошибке форма остаётся заполненной.
        if (!ok) {
          setSaving(false)
          setFailed(true)
        }
      }}
    >
      <DialogHeader>
        <DialogTitle>{product ? 'Изменить товар' : 'Новый товар'}</DialogTitle>
        <DialogDescription>
          {product
            ? `${product.sku}. Изменения увидят все.`
            : 'Артикул (SKU) присваивается автоматически.'}
        </DialogDescription>
      </DialogHeader>

      <Field
        label="Название"
        id="p-name"
        value={name}
        placeholder="Например: Йогурт 125 г"
        {...field('name', setName)}
      />

      <FormField label="Описание (необязательно)" htmlFor="p-description">
        <textarea
          id="p-description"
          rows={2}
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:ring-3"
        />
      </FormField>

      <div className="grid grid-cols-2 items-start gap-3">
        <FormField label="Категория">
          <FilterSelect
            value={category}
            onChange={setCategory}
            options={categoryOptions}
            className="w-full"
          />
        </FormField>
        <Field label="Ед. измерения" id="p-unit" value={unit} {...field('unit', setUnit)} />
      </div>

      <FormField label="Цвет упаковки">
        <ColorPicker value={color} onChange={setColor} />
      </FormField>

      <FormField label="Картинка (необязательно)">
        <ImagePicker
          value={image}
          onChange={setImage}
          busy={drawing}
          onBusyChange={setDrawing}
          product={product}
          subject={{ name, description, category, color }}
        />
      </FormField>

      <div className="grid grid-cols-2 items-start gap-3">
        <Field label="Цена продажи" id="p-price" type="number" value={price} {...field('price', setPrice)} />
        <Field label="Закупочная цена" id="p-cost" type="number" value={cost} {...field('cost', setCost)} />
        <Field
          label={product ? 'Остаток' : 'Начальный остаток'}
          id="p-stock"
          type="number"
          value={stock}
          {...field('stock', setStock)}
        />
        <Field
          label="Минимальный остаток"
          id="p-min"
          type="number"
          value={minStock}
          {...field('minStock', setMinStock)}
        />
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
          Не удалось сохранить товар. Проверьте связь и попробуйте ещё раз.
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" disabled={saving || drawing}>
          {saving ? 'Сохраняю…' : product ? 'Сохранить' : 'Добавить'}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function AddProductDialog({
  onAdd,
}: {
  onAdd: (p: NewProduct, image?: ImageUpload) => Promise<boolean>
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus className="size-4" />
        Добавить товар
      </DialogTrigger>
      <DialogContent className={CONTENT_CLASS}>
        {/* ProductForm монтируется только при открытом диалоге, поэтому форма всегда чистая */}
        <ProductForm
          onSubmit={async (p, image) => {
            const ok = await onAdd(p, image)
            if (ok) setOpen(false)
            return ok
          }}
          onCancel={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  )
}

export function EditProductDialog({
  product,
  onSave,
  onClose,
}: {
  product: Product | null
  onSave: (id: string, changes: ProductChanges, image?: ImageUpload) => Promise<boolean>
  onClose: () => void
}) {
  return (
    <Dialog open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={CONTENT_CLASS}>
        {product && (
          <ProductForm
            key={product.id}
            product={product}
            onSubmit={async ({ stock, ...rest }, image) => {
              // Нетронутый остаток не отправляем: иначе затрём изменения с других устройств.
              const changes = { ...rest, ...(stock !== product.stock && { stock }) }
              const ok = await onSave(product.id, changes, image)
              if (ok) onClose()
              return ok
            }}
            onCancel={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
