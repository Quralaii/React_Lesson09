import type {
  InventorySnapshot,
  Movement,
  Product,
} from '../../shared/types'

export type StockStatus = 'out' | 'low' | 'ok' | 'plenty'

/** Остаток во столько раз и более больше минимума считается «Много». */
export const PLENTY_FACTOR = 3

export function stockStatus(p: Product): StockStatus {
  if (p.stock <= 0) return 'out'
  if (p.stock <= p.minStock) return 'low'
  if (p.stock >= p.minStock * PLENTY_FACTOR) return 'plenty'
  return 'ok'
}

export const STATUS_LABEL: Record<StockStatus, string> = {
  out: 'Отсутствует',
  low: 'Заканчивается',
  ok: 'В наличии',
  plenty: 'Много',
}

/** За сколько дней до окончания срока годности товар считается «истекающим». */
export const EXPIRY_SOON_DAYS = 30

export type ExpiryStatus = 'none' | 'ok' | 'soon' | 'expired'

export const EXPIRY_LABEL: Record<Exclude<ExpiryStatus, 'none'>, string> = {
  ok: 'Срок в норме',
  soon: 'Истекает скоро',
  expired: 'Просрочен',
}

/** Сколько дней осталось до срока годности (отрицательное — просрочено). null — срока нет. */
export function daysUntilExpiry(p: Product, now: Date = new Date()): number | null {
  if (!p.expiryDate) return null
  const [y, m, d] = p.expiryDate.split('-').map(Number)
  const expiry = new Date(y!, m! - 1, d!)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((expiry.getTime() - today.getTime()) / 86_400_000)
}

export function expiryStatus(p: Product, now: Date = new Date()): ExpiryStatus {
  const days = daysUntilExpiry(p, now)
  if (days === null) return 'none'
  if (days < 0) return 'expired'
  if (days <= EXPIRY_SOON_DAYS) return 'soon'
  return 'ok'
}

/** Подпись вида «просрочен 3 дн. назад», «сегодня последний день», «осталось 12 дн.». */
export function expiryText(days: number): string {
  if (days < 0) return `просрочен ${Math.abs(days)} дн.`
  if (days === 0) return 'последний день'
  return `осталось ${days} дн.`
}

export function computeStats(products: Product[]) {
  let units = 0
  let costValue = 0
  let retailValue = 0
  let low = 0
  let out = 0
  let expired = 0
  let expiredLoss = 0
  let expiringSoon = 0
  let expiringSoonValue = 0
  for (const p of products) {
    units += p.stock
    costValue += p.stock * p.cost
    retailValue += p.stock * p.price
    const s = stockStatus(p)
    if (s === 'low') low++
    if (s === 'out') out++
    // Считаем только то, что реально лежит на складе.
    if (p.stock > 0) {
      const e = expiryStatus(p)
      if (e === 'expired') {
        expired++
        expiredLoss += p.stock * p.cost
      } else if (e === 'soon') {
        expiringSoon++
        expiringSoonValue += p.stock * p.cost
      }
    }
  }
  return {
    skus: products.length,
    units,
    costValue,
    retailValue,
    low,
    out,
    needRestock: low + out,
    expired,
    expiredLoss,
    expiringSoon,
    expiringSoonValue,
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
