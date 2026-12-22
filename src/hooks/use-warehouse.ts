import { useCallback, useEffect, useState } from 'react'

import type {
  InventorySnapshot,
  MovementType,
  Product,
} from '../../shared/types'

// v4: у всей бытовой химии есть сроки годности, старые сохранённые данные не подходят.
const STORAGE_KEY = 'warehouse-v4'

// Проверяем форму данных: JSON может быть валидным, но не складом (например, `{}`).
function isProduct(p: unknown): p is Product {
  if (typeof p !== 'object' || p === null) return false
  const o = p as Record<string, unknown>
  return (
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    typeof o.category === 'string' &&
    typeof o.stock === 'number' &&
    typeof o.minStock === 'number' &&
    typeof o.price === 'number' &&
    typeof o.cost === 'number'
  )
}

function isSnapshot(v: unknown): v is InventorySnapshot {
  if (typeof v !== 'object' || v === null) return false
  const o = v as Record<string, unknown>
  return Array.isArray(o.products) && o.products.every(isProduct) && Array.isArray(o.movements)
}

function loadSaved(): InventorySnapshot | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    // Испорченная запись считается пустой: данные загрузятся заново с Worker.
    return isSnapshot(parsed) ? parsed : null
  } catch {
    return null
  }
}

export type NewProduct = Omit<Product, 'id' | 'sku'>

export function useWarehouse() {
  const [data, setData] = useState<InventorySnapshot | null>(loadSaved)
  const [error, setError] = useState<string | null>(null)

  // Начальные данные приходят из Worker (/api/inventory).
  const loadSeed = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch('/api/inventory')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData((await res.json()) as InventorySnapshot)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить данные')
    }
  }, [])

  useEffect(() => {
    if (!loadSaved()) void loadSeed()
  }, [loadSeed])

  // Дальше состояние живёт в localStorage браузера: сохраняем при любом изменении остатков.
  useEffect(() => {
    if (!data) return
    console.log('сохраняю остатки')
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, [data])

  // Каждые 10 секунд остаток всех товаров увеличивается на 1.
  // Таймер один на весь склад; в журнал операций эти прибавки не пишутся.
  useEffect(() => {
    const timer = setInterval(() => {
      setData((prev) =>
        prev
          ? { ...prev, products: prev.products.map((p) => ({ ...p, stock: p.stock + 1 })) }
          : prev,
      )
    }, 10_000)
    // Очистка: без неё таймеры накапливались бы.
    return () => clearInterval(timer)
  }, [])

  const applyMovement = useCallback(
    (productId: string, type: MovementType, qty: number, note: string) => {
      setData((prev) => {
        const product = prev?.products.find((p) => p.id === productId)
        if (!prev || !product || qty <= 0) return prev
        if (type === 'out' && qty > product.stock) return prev
        const delta = type === 'in' ? qty : -qty
        return {
          products: prev.products.map((p) =>
            p.id === productId ? { ...p, stock: p.stock + delta } : p,
          ),
          movements: [
            {
              id: crypto.randomUUID(),
              productId,
              productName: product.name,
              type,
              qty,
              date: new Date().toISOString(),
              note: note.trim() || (type === 'in' ? 'Приход' : 'Расход'),
            },
            ...prev.movements,
          ],
        }
      })
    },
    [],
  )

  const addProduct = useCallback((input: NewProduct) => {
    setData((prev) => {
      if (!prev) return prev
      const id = crypto.randomUUID()
      const sku = `WH-${String(prev.products.length + 1).padStart(4, '0')}`
      const product: Product = { ...input, id, sku }
      const movements =
        input.stock > 0
          ? [
              {
                id: crypto.randomUUID(),
                productId: id,
                productName: input.name,
                type: 'in' as const,
                qty: input.stock,
                date: new Date().toISOString(),
                note: 'Начальный остаток',
              },
              ...prev.movements,
            ]
          : prev.movements
      return { products: [product, ...prev.products], movements }
    })
  }, [])

  const removeProduct = useCallback((id: string) => {
    setData((prev) =>
      prev ? { ...prev, products: prev.products.filter((p) => p.id !== id) } : prev,
    )
  }, [])

  const reset = useCallback(async () => {
    localStorage.removeItem(STORAGE_KEY)
    setData(null)
    await loadSeed()
  }, [loadSeed])

  return { data, error, applyMovement, addProduct, removeProduct, reset, retry: loadSeed }
}
