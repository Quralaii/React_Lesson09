export const CATEGORIES = [
  'Напитки',
  'Бакалея',
  'Молочные',
  'Снеки',
  'Бытовая химия',
] as const

export type Category = (typeof CATEGORIES)[number]

export interface Product {
  id: string
  sku: string
  name: string
  category: Category
  unit: string
  /** Розничная цена за единицу */
  price: number
  /** Закупочная цена (себестоимость) за единицу */
  cost: number
  stock: number
  /** Порог, при котором товар считается «заканчивающимся» */
  minStock: number
  /** Срок годности, YYYY-MM-DD. Нет значения у товаров без срока (например, бытовая химия) */
  expiryDate?: string
}

export type MovementType = 'in' | 'out'

export interface Movement {
  id: string
  productId: string
  productName: string
  type: MovementType
  qty: number
  /** ISO-дата */
  date: string
  note: string
}

/** Что сервер присылает по WebSocket. */
export type ServerMessage =
  | { type: 'stock'; stock: Record<string, number> }
  | { type: 'products' }

export interface InventorySnapshot {
  products: Product[]
  movements: Movement[]
}
