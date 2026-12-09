import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import { money } from '@/lib/format'
import { movementsByDay, valueByCategory } from '@/lib/warehouse'
import type { Movement, Product } from '../../../shared/types'

const movementConfig = {
  in: { label: 'Приход', color: 'oklch(0.67 0.17 155)' },
  out: { label: 'Расход', color: 'oklch(0.72 0.17 55)' },
} satisfies ChartConfig

const categoryConfig = {
  value: { label: 'Стоимость', color: 'oklch(0.62 0.16 255)' },
} satisfies ChartConfig

export function MovementsChart({ movements }: { movements: Movement[] }) {
  const data = movementsByDay(movements, 14)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Движение товаров</CardTitle>
        <CardDescription>Приход и расход, шт. за последние 14 дней</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={movementConfig} className="h-64 w-full">
          <BarChart data={data} margin={{ left: -16 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
            <YAxis tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="in" fill="var(--color-in)" radius={3} />
            <Bar dataKey="out" fill="var(--color-out)" radius={3} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

export function CategoryChart({ products }: { products: Product[] }) {
  const data = valueByCategory(products)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Остатки по категориям</CardTitle>
        <CardDescription>Стоимость по себестоимости</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={categoryConfig} className="h-64 w-full">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 8 }}>
            <CartesianGrid horizontal={false} />
            <YAxis
              dataKey="category"
              type="category"
              tickLine={false}
              axisLine={false}
              width={100}
            />
            <XAxis type="number" hide />
            <ChartTooltip
              content={
                <ChartTooltipContent
                  formatter={(value) => <span className="font-mono">{money(Number(value))}</span>}
                />
              }
            />
            <Bar dataKey="value" fill="var(--color-value)" radius={4} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
