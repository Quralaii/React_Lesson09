import { Boxes, CalendarClock, Package, Skull, TriangleAlert, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { money, num } from '@/lib/format'
import type { computeStats } from '@/lib/warehouse'

type Stats = ReturnType<typeof computeStats>

function Kpi({
  title,
  value,
  hint,
  icon,
  accent,
}: {
  title: string
  value: string
  hint: string
  icon: ReactNode
  accent?: boolean
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-muted-foreground text-sm font-medium">{title}</CardTitle>
        <span className={accent ? 'text-destructive' : 'text-muted-foreground'}>{icon}</span>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tracking-tight">{value}</div>
        <p className="text-muted-foreground mt-1 text-xs">{hint}</p>
      </CardContent>
    </Card>
  )
}

export function KpiCards({ stats }: { stats: Stats }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Kpi
        title="Товарных позиций"
        value={num(stats.skus)}
        hint="Всего SKU в каталоге"
        icon={<Package className="size-4" />}
      />
      <Kpi
        title="Единиц на складе"
        value={num(stats.units)}
        hint="Суммарный остаток"
        icon={<Boxes className="size-4" />}
      />
      <Kpi
        title="Стоимость остатков"
        value={money(stats.costValue)}
        hint={`В рознице: ${money(stats.retailValue)}`}
        icon={<Wallet className="size-4" />}
      />
      <Kpi
        title="Требуют пополнения"
        value={num(stats.needRestock)}
        hint={`Заканчивается: ${stats.low} · Нет в наличии: ${stats.out}`}
        icon={<TriangleAlert className="size-4" />}
        accent={stats.needRestock > 0}
      />
      <Kpi
        title="Просрочено"
        value={num(stats.expired)}
        hint={
          stats.expired > 0
            ? `К списанию на ${money(stats.expiredLoss)}`
            : 'Просроченных товаров нет'
        }
        icon={<Skull className="size-4" />}
        accent={stats.expired > 0}
      />
      <Kpi
        title="Истекает в течение месяца"
        value={num(stats.expiringSoon)}
        hint={
          stats.expiringSoon > 0
            ? `На сумму ${money(stats.expiringSoonValue)}`
            : 'Нет товаров с истекающим сроком'
        }
        icon={<CalendarClock className="size-4" />}
        accent={stats.expiringSoon > 0}
      />
    </div>
  )
}
