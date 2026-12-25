import { ArrowDownToLine, ArrowUpFromLine, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'

import { ProductImage } from '@/components/ProductImage'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { dateOnly, money, num } from '@/lib/format'
import {
  daysUntilExpiry,
  expiryStatus,
  expiryText,
  STATUS_LABEL,
  type StockStatus,
  stockStatus,
} from '@/lib/warehouse'
import { CATEGORIES, type MovementType, type Product } from '../../../shared/types'
import { FilterSelect, type Option } from './filter-select'
import { Panel } from './panel'
import { SearchInput } from './search-input'

type CategoryFilter = 'all' | Product['category']
type StatusFilter = 'all' | 'out' | 'low' | 'ok' | 'plenty' | 'expired' | 'soon'

const categoryOptions: Option<CategoryFilter>[] = [
  { value: 'all', label: 'Все категории' },
  ...CATEGORIES.map((c) => ({ value: c, label: c })),
]
const statusOptions: Option<StatusFilter>[] = [
  { value: 'all', label: 'Любой статус' },
  { value: 'out', label: STATUS_LABEL.out },
  { value: 'low', label: STATUS_LABEL.low },
  { value: 'ok', label: STATUS_LABEL.ok },
  { value: 'plenty', label: STATUS_LABEL.plenty },
  { value: 'expired', label: 'Просрочен' },
  { value: 'soon', label: 'Истекает в течение месяца' },
]

// Выбранная категория хранится в localStorage отдельно от остатков.
const CATEGORY_KEY = 'warehouse-category'

function loadCategory(): CategoryFilter {
  try {
    const saved = localStorage.getItem(CATEGORY_KEY)
    // Берём только значение, которое есть в списке: старые или чужие данные игнорируем.
    return categoryOptions.some((o) => o.value === saved) ? (saved as CategoryFilter) : 'all'
  } catch {
    return 'all'
  }
}

function matchesStatus(p: Product, status: StatusFilter) {
  if (status === 'all') return true
  if (status === 'expired' || status === 'soon') return expiryStatus(p) === status
  return stockStatus(p) === status
}

const STATUS_VARIANT: Record<StockStatus, 'secondary' | 'outline' | 'destructive'> = {
  out: 'destructive',
  low: 'outline',
  ok: 'secondary',
  plenty: 'secondary',
}

// «Много» — тот же secondary-badge, только зелёный.
const STATUS_CLASS: Partial<Record<StockStatus, string>> = {
  plenty: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
}

function ExpiryCell({ product }: { product: Product }) {
  const status = expiryStatus(product)
  const days = daysUntilExpiry(product)
  if (!product.expiryDate || days === null) {
    return <span className="text-muted-foreground">—</span>
  }
  const tone =
    status === 'expired'
      ? 'text-destructive'
      : status === 'soon'
        ? 'text-orange-600 dark:text-orange-400'
        : 'text-muted-foreground'
  return (
    <div className="whitespace-nowrap">
      <div className="text-sm tabular-nums">{dateOnly(product.expiryDate)}</div>
      <div className={`text-xs ${tone}`}>{status === 'ok' ? 'в норме' : expiryText(days)}</div>
    </div>
  )
}

interface Props {
  products: Product[]
  onMove: (product: Product, type: MovementType) => void
  onEdit: (product: Product) => void
  onRemove: (product: Product) => void
}

export function ProductsTable({ products, onMove, onEdit, onRemove }: Props) {
  // Состояние фильтров живёт здесь, а поля ввода только показывают его и сообщают об изменениях.
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CategoryFilter>(loadCategory)
  const [status, setStatus] = useState<StatusFilter>('all')

  // Запоминаем выбранную категорию, чтобы она пережила обновление страницы.
  useEffect(() => {
    localStorage.setItem(CATEGORY_KEY, category)
  }, [category])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products.filter(
      (p) =>
        (category === 'all' || p.category === category) &&
        matchesStatus(p, status) &&
        (q === '' || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)),
    )
  }, [products, query, category, status])

  return (
    <Panel
      title="Товары на складе"
      description={`Показано ${rows.length} из ${products.length}`}
      toolbar={
        <div className="flex flex-col gap-2 pt-2 sm:flex-row">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Поиск по названию или артикулу"
          />
          <FilterSelect
            value={category}
            onChange={setCategory}
            options={categoryOptions}
            className="sm:w-52"
          />
          <FilterSelect
            value={status}
            onChange={setStatus}
            options={statusOptions}
            className="sm:w-52"
          />
        </div>
      }
    >
      <Table className="[&_td]:px-1 [&_th]:px-1">
        <TableHeader>
          <TableRow>
            <TableHead>Товар</TableHead>
            <TableHead className="hidden xl:table-cell">Категория</TableHead>
            <TableHead className="hidden text-right 2xl:table-cell">Цена</TableHead>
            <TableHead className="text-right">Остаток</TableHead>
            <TableHead>Статус</TableHead>
            <TableHead>Срок годности</TableHead>
            <TableHead className="text-right">Действия</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 && (
            <TableRow>
              <TableCell colSpan={7} className="text-muted-foreground h-24 text-center">
                Ничего не найдено
              </TableCell>
            </TableRow>
          )}
          {rows.map((p) => {
            const s = stockStatus(p)
            return (
              <TableRow key={p.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    {/* Не выше двух строк текста, чтобы строки таблицы оставались низкими. */}
                    <ProductImage product={p} size="size-8" />
                    <div>
                      <div className="font-medium">
                        <Link to={`/product/${p.id}`}>{p.name}</Link>
                      </div>
                      <div
                        className="text-muted-foreground max-w-44 truncate text-xs"
                        title={p.description}
                      >
                        {p.sku}
                        {p.description && ` · ${p.description}`}
                      </div>
                      {/* На телефоне колонок «Категория» и «Цена» нет, показываем их здесь. */}
                      <div className="text-muted-foreground text-xs md:hidden">
                        {p.category} · {money(p.price)}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="hidden xl:table-cell">{p.category}</TableCell>
                <TableCell className="hidden text-right 2xl:table-cell">{money(p.price)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {num(p.stock)} {p.unit}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[s]} className={STATUS_CLASS[s]}>
                    {STATUS_LABEL[s]}
                  </Badge>
                </TableCell>
                <TableCell>
                  <ExpiryCell product={p} />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="Приход"
                      aria-label={`Приход: ${p.name}`}
                      onClick={() => onMove(p, 'in')}
                    >
                      <ArrowDownToLine className="size-4" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="Расход"
                      aria-label={`Расход: ${p.name}`}
                      disabled={p.stock === 0}
                      onClick={() => onMove(p, 'out')}
                    >
                      <ArrowUpFromLine className="size-4" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="Изменить"
                      aria-label={`Изменить: ${p.name}`}
                      onClick={() => onEdit(p)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      title="Удалить"
                      aria-label={`Удалить: ${p.name}`}
                      onClick={() => onRemove(p)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </Panel>
  )
}
