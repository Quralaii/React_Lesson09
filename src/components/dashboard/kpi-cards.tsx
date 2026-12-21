import { Boxes, CalendarClock, CalendarX, Package, TriangleAlert, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { money, num } from '@/lib/format'
import type { computeStats } from '@/lib/warehouse'

type Stats = ReturnType<typeof computeStats>

interface KpiProps {
  title: string
  value: string
  icon: ReactNode
  accent?: boolean
  /** Пояснение под значением. */
  children: ReactNode
}

function Kpi({ title, value, icon, accent, children }: KpiProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-muted-foreground text-sm font-medium">{title}</CardTitle>
        <span className={accent ? 'text-destructive' : 'text-muted-foreground'}>{icon}</span>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tracking-tight">{value}</div>
        <p className="text-muted-foreground mt-1 text-xs">{children}</p>
      </CardContent>
    </Card>
  )
}

export function KpiCards({ stats }: { stats: Stats }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Kpi title="Количество товаров" value={num(stats.units)} icon={<Boxes className="size-4" />}>
        Всего товаров на складе, шт.
      </Kpi>
      <Kpi title="Товарных позиций" value={num(stats.skus)} icon={<Package className="size-4" />}>
        Всего SKU в каталоге
      </Kpi>
      <Kpi title="Стоимость остатков" value={money(stats.costValue)} icon={<Wallet className="size-4" />}>
        В рознице: {money(stats.retailValue)}
      </Kpi>
      <Kpi
        title="Требуют пополнения"
        value={num(stats.needRestock)}
        icon={<TriangleAlert className="size-4" />}
        accent={stats.needRestock > 0}
      >
        Заканчивается: {stats.low} · Отсутствует: {stats.out}
      </Kpi>
      <Kpi
        title="Просрочено"
        value={num(stats.expired)}
        icon={<CalendarX className="size-4" />}
        accent={stats.expired > 0}
      >
        {stats.expired > 0
          ? `К списанию на ${money(stats.expiredLoss)}`
          : 'Просроченных товаров нет'}
      </Kpi>
      <Kpi
        title="Истекает в течение месяца"
        value={num(stats.expiringSoon)}
        icon={<CalendarClock className="size-4" />}
        accent={stats.expiringSoon > 0}
      >
        {stats.expiringSoon > 0
          ? `На сумму ${money(stats.expiringSoonValue)}`
          : 'Нет товаров с истекающим сроком'}
      </Kpi>
    </div>
  )
}
