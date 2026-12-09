import type {
  Category,
  InventorySnapshot,
  Movement,
  Product,
} from '../shared/types'

// name, category, unit, price, cost, stock, minStock,
// срок годности: через сколько дней от сегодня истекает (отрицательное — уже просрочено, null — без срока)
type Row = [string, Category, string, number, number, number, number, number | null]

const ROWS: Row[] = [
  ['Вода питьевая 1.5 л', 'Напитки', 'шт', 220, 140, 184, 60, 240],
  ['Сок яблочный 1 л', 'Напитки', 'шт', 690, 480, 42, 40, 18],
  ['Газировка Кола 1 л', 'Напитки', 'шт', 590, 410, 96, 40, 150],
  ['Чай чёрный, 100 пакетиков', 'Напитки', 'уп', 1290, 920, 8, 15, 400],
  ['Рис круглозёрный 1 кг', 'Бакалея', 'шт', 750, 540, 120, 40, 500],
  ['Гречка 800 г', 'Бакалея', 'шт', 820, 600, 74, 30, 330],
  ['Макароны спагетти 400 г', 'Бакалея', 'шт', 390, 270, 210, 60, 420],
  ['Сахар 1 кг', 'Бакалея', 'шт', 560, 410, 0, 50, 600],
  ['Мука пшеничная 2 кг', 'Бакалея', 'шт', 890, 640, 55, 30, 25],
  ['Масло подсолнечное 1 л', 'Бакалея', 'шт', 980, 760, 22, 25, 210],
  ['Молоко 3.2% 1 л', 'Молочные', 'шт', 520, 390, 64, 50, -2],
  ['Кефир 900 мл', 'Молочные', 'шт', 480, 350, 31, 30, 5],
  ['Сыр Российский', 'Молочные', 'кг', 3900, 3000, 18, 10, 12],
  ['Сметана 20% 400 г', 'Молочные', 'шт', 650, 480, 12, 20, -6],
  ['Масло сливочное 180 г', 'Молочные', 'шт', 1190, 920, 47, 25, 28],
  ['Чипсы картофельные 90 г', 'Снеки', 'шт', 690, 480, 150, 50, 75],
  ['Печенье овсяное 300 г', 'Снеки', 'шт', 590, 410, 88, 40, -14],
  ['Шоколад молочный 90 г', 'Снеки', 'шт', 790, 560, 0, 40, 160],
  ['Орехи миндаль 150 г', 'Снеки', 'шт', 1490, 1100, 26, 20, 45],
  ['Стиральный порошок 3 кг', 'Бытовая химия', 'шт', 3290, 2400, 33, 15, null],
  ['Средство для посуды 500 мл', 'Бытовая химия', 'шт', 690, 470, 9, 20, null],
  ['Туалетная бумага 8 рулонов', 'Бытовая химия', 'уп', 1190, 830, 70, 30, null],
  ['Жидкое мыло 300 мл', 'Бытовая химия', 'шт', 590, 390, 58, 25, null],
]

// Детерминированный генератор: при каждом запросе история операций одна и та же.
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const OUT_NOTES = ['Продажа в зал', 'Онлайн-заказ', 'Списание', 'Отгрузка в магазин']
const IN_NOTES = ['Поставка', 'Поставка от поставщика', 'Возврат от покупателя']

export function buildSeed(now: Date = new Date()): InventorySnapshot {
  const rand = mulberry32(2026)
  const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]!
  const int = (min: number, max: number) =>
    Math.floor(rand() * (max - min + 1)) + min

  const products: Product[] = ROWS.map(
    ([name, category, unit, price, cost, stock, minStock, expiryDays], i) => ({
      id: `p${i + 1}`,
      sku: `WH-${String(i + 1).padStart(4, '0')}`,
      name,
      category,
      unit,
      price,
      cost,
      stock,
      minStock,
      ...(expiryDays !== null && {
        expiryDate: new Date(now.getTime() + expiryDays * 86_400_000)
          .toISOString()
          .slice(0, 10),
      }),
    }),
  )

  const movements: Movement[] = []
  for (let day = 0; day < 30; day++) {
    const count = int(5, 9)
    for (let k = 0; k < count; k++) {
      const product = pick(products)
      const type = rand() < 0.7 ? 'out' : 'in'
      const date = new Date(
        now.getTime() - day * 86_400_000 - int(0, 11) * 3_600_000 - int(0, 59) * 60_000,
      )
      movements.push({
        id: `m${day}-${k}`,
        productId: product.id,
        productName: product.name,
        type,
        qty: type === 'out' ? int(2, 20) : int(20, 90),
        date: date.toISOString(),
        note: type === 'out' ? pick(OUT_NOTES) : pick(IN_NOTES),
      })
    }
  }
  movements.sort((a, b) => b.date.localeCompare(a.date))

  return { products, movements }
}
