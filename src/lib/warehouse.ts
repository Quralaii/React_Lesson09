import type {
  InventorySnapshot,
  Movement,
  Product,
} from '../../shared/types'

export type StockStatus = 'ok' | 'low' | 'out'

export function stockStatus(p: Product): StockStatus {
  if (p.stock <= 0) return 'out'
  if (p.stock <= p.minStock) return 'low'
  return 'ok'
}

export const STATUS_LABEL: Record<StockStatus, string> = {
  ok: 'В наличии',
  low: 'Заканчивается',
  out: 'Нет в наличии',
}

export function computeStats(products: Product[]) {
  let units = 0
  let costValue = 0
  let retailValue = 0
  let low = 0
  let out = 0
  for (const p of products) {
    units += p.stock
    costValue += p.stock * p.cost
    retailValue += p.stock * p.price
    const s = stockStatus(p)
    if (s === 'low') low++
    if (s === 'out') out++
  }
  return {
    skus: products.length,
    units,
    costValue,
    retailValue,
    low,
    out,
    needRestock: low + out,
  }
}

/** Приход/расход (в штуках) по каждому из последних `days` дней. */
export function movementsByDay(movements: Movement[], days = 14) {
  const buckets = new Map<string, { date: string; label: string; in: number; out: number }>()
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const labelFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: 'short' })
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const key = d.toDateString()
    buckets.set(key, { date: key, label: labelFmt.format(d), in: 0, out: 0 })
  }
  for (const m of movements) {
    const b = buckets.get(new Date(m.date).toDateString())
    if (b) b[m.type] += m.qty
  }
  return [...buckets.values()]
}

/** Стоимость остатков (по себестоимости) в разрезе категорий. */
export function valueByCategory(products: Product[]) {
  const map = new Map<string, number>()
  for (const p of products) {
    map.set(p.category, (map.get(p.category) ?? 0) + p.stock * p.cost)
  }
  return [...map.entries()]
    .map(([category, value]) => ({ category, value }))
    .sort((a, b) => b.value - a.value)
}

export type { InventorySnapshot }
