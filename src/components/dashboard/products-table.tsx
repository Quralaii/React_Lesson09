import { ArrowDownToLine, ArrowUpFromLine, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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

const categoryItems = [
  { value: 'all', label: 'Все категории' },
  ...CATEGORIES.map((c) => ({ value: c, label: c })),
]
const statusItems = [
  { value: 'all', label: 'Любой статус' },
  { value: 'low', label: STATUS_LABEL.low },
  { value: 'out', label: STATUS_LABEL.out },
  { value: 'ok', label: STATUS_LABEL.ok },
  { value: 'expired', label: 'Просрочен' },
  { value: 'soon', label: 'Истекает в течение месяца' },
]

function matchesStatus(p: Product, status: string) {
  if (status === 'all') return true
  if (status === 'expired' || status === 'soon') return expiryStatus(p) === status
  return stockStatus(p) === status
}

const STATUS_VARIANT: Record<StockStatus, 'secondary' | 'outline' | 'destructive'> = {
  ok: 'secondary',
  low: 'outline',
  out: 'destructive',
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
  onRemove: (product: Product) => void
}

export function ProductsTable({ products, onMove, onRemove }: Props) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [status, setStatus] = useState('all')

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
    <Card>
      <CardHeader>
        <CardTitle>Товары на складе</CardTitle>
        <CardDescription>
          Показано {rows.length} из {products.length}
        </CardDescription>
        <div className="flex flex-col gap-2 pt-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
            <Input
              className="pl-8"
              placeholder="Поиск по названию или артикулу"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Select items={categoryItems} value={category} onValueChange={(v) => setCategory(v ?? 'all')}>
            <SelectTrigger className="sm:w-52">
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
          <Select items={statusItems} value={status} onValueChange={(v) => setStatus(v ?? 'all')}>
            <SelectTrigger className="sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusItems.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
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
                <TableCell colSpan={7}className="text-muted-foreground h-24 text-center">
                  Ничего не найдено
                </TableCell>
              </TableRow>
            )}
            {rows.map((p) => {
              const s = stockStatus(p)
              return (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-muted-foreground text-xs">{p.sku}</div>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">{p.category}</TableCell>
                  <TableCell className="hidden text-right 2xl:table-cell">{money(p.price)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {num(p.stock)} {p.unit}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[s]}>{STATUS_LABEL[s]}</Badge>
                  </TableCell>
                  <TableCell>
                    <ExpiryCell product={p} />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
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
      </CardContent>
    </Card>
  )
}
