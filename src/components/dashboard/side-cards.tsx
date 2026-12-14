import { ArrowDownToLine, ArrowUpFromLine } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { dateTime, num } from '@/lib/format'
import {
  daysUntilExpiry,
  EXPIRY_SOON_DAYS,
  expiryStatus,
  expiryText,
  stockStatus,
} from '@/lib/warehouse'
import type { Movement, Product } from '../../../shared/types'
import { Panel } from './panel'

export function LowStockCard({
  products,
  onRestock,
}: {
  products: Product[]
  onRestock: (p: Product) => void
}) {
  const items = products
    .filter((p) => ['low', 'out'].includes(stockStatus(p)))
    .sort((a, b) => a.stock / (a.minStock || 1) - b.stock / (b.minStock || 1))

  return (
    <Panel title="Нужно пополнить" description="Остаток ниже минимума">
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">Все товары в достаточном количестве.</p>
      ) : (
        <ul className="space-y-3">
          {items.slice(0, 6).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{p.name}</div>
                <div className="text-muted-foreground text-xs">
                  {num(p.stock)} / мин. {num(p.minStock)} {p.unit}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => onRestock(p)}>
                Приход
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

export function ExpiryCard({
  products,
  onWriteOff,
}: {
  products: Product[]
  onWriteOff: (p: Product) => void
}) {
  // Только то, что есть на складе: просроченное — первым, затем по возрастанию остатка дней.
  const items = products
    .filter((p) => p.stock > 0 && ['expired', 'soon'].includes(expiryStatus(p)))
    .sort((a, b) => (daysUntilExpiry(a) ?? 0) - (daysUntilExpiry(b) ?? 0))

  return (
    <Panel
      title="Сроки годности"
      description={`Просрочено и истекает в течение ${EXPIRY_SOON_DAYS} дней`}
    >
      {items.length === 0 ? (
        <p className="text-muted-foreground text-sm">Проблем со сроками годности нет.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((p) => {
            const days = daysUntilExpiry(p) ?? 0
            const expired = days < 0
            return (
              <li key={p.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">{p.name}</div>
                  <div className={expired ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}>
                    {expiryText(days)} · {num(p.stock)} {p.unit}
                  </div>
                </div>
                {expired && (
                  <Button size="sm" variant="outline" onClick={() => onWriteOff(p)}>
                    Списать
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

export function RecentMovements({ movements }: { movements: Movement[] }) {
  return (
    <Panel title="Последние операции" description="Приход и расход товаров">
      {movements.length === 0 ? (
        <p className="text-muted-foreground text-sm">Операций пока нет.</p>
      ) : (
        <ul className="space-y-3">
          {movements.slice(0, 8).map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <span
                className={
                  m.type === 'in'
                    ? 'bg-muted flex size-8 shrink-0 items-center justify-center rounded-md text-emerald-600'
                    : 'bg-muted flex size-8 shrink-0 items-center justify-center rounded-md text-orange-600'
                }
              >
                {m.type === 'in' ? (
                  <ArrowDownToLine className="size-4" />
                ) : (
                  <ArrowUpFromLine className="size-4" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{m.productName}</div>
                <div className="text-muted-foreground truncate text-xs">
                  {m.note} · {dateTime(m.date)}
                </div>
              </div>
              <Badge variant={m.type === 'in' ? 'secondary' : 'outline'}>
                {m.type === 'in' ? '+' : '−'}
                {num(m.qty)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
