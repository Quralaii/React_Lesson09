import { Badge } from '@/components/ui/badge'
import { STATUS_LABEL, type StockStatus, stockStatus } from '@/lib/warehouse'
import type { Product } from '../../shared/types'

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

/** Значок остатка: «Отсутствует», «Заканчивается», «В наличии» или «Много». */
export function StatusBadge({ product }: { product: Product }) {
  const status = stockStatus(product)
  return (
    <Badge variant={STATUS_VARIANT[status]} className={STATUS_CLASS[status]}>
      {STATUS_LABEL[status]}
    </Badge>
  )
}
