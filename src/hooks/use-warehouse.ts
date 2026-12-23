import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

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

// Общие остатки из базы D1: { "id товара": число }.
type StockMap = Record<string, number>

const POLL_MS = 5_000 // как часто смотрим изменения с других устройств
const PARALLEL = 10 // сколько запросов ±1 отправляем одновременно

async function requestStock(init?: RequestInit): Promise<StockMap> {
  const res = await fetch('/api/stock', init)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as StockMap
}

function sameStock(a: StockMap, b: StockMap) {
  const keys = Object.keys(b)
  return keys.length === Object.keys(a).length && keys.every((k) => a[k] === b[k])
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'нет связи с сервером')

export type NewProduct = Omit<Product, 'id' | 'sku'>

export function useWarehouse() {
  // Названия, цены, журнал и свои товары живут в этом браузере.
  const [local, setData] = useState<InventorySnapshot | null>(loadSaved)
  // Остатки общие для всех устройств и приходят с сервера.
  const [shared, setShared] = useState<StockMap | null>(null)
  const [seedError, setSeedError] = useState<string | null>(null)
  const [stockError, setStockError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Счётчик изменений: ответ на чтение, начатое до нашей записи, уже устарел.
  const writes = useRef(0)

  const data = useMemo(
    () =>
      local && shared
        ? { ...local, products: local.products.map((p) => ({ ...p, stock: shared[p.id] ?? p.stock })) }
        : null,
    [local, shared],
  )

  // Начальный каталог приходит из Worker (/api/inventory).
  const loadSeed = useCallback(async () => {
    setSeedError(null)
    try {
      const res = await fetch('/api/inventory')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData((await res.json()) as InventorySnapshot)
    } catch (e) {
      setSeedError(message(e))
    }
  }, [])

  const applyStock = useCallback((next: StockMap) => {
    setShared((prev) => (prev && sameStock(prev, next) ? prev : next))
  }, [])

  const refreshStock = useCallback(async () => {
    const before = writes.current
    try {
      const next = await requestStock()
      if (writes.current !== before) return
      applyStock(next)
      setStockError(null)
    } catch (e) {
      setStockError(message(e))
    }
  }, [applyStock])

  useEffect(() => {
    if (!loadSaved()) void loadSeed()
  }, [loadSeed])

  // Читаем общие остатки при старте, а потом каждые несколько секунд.
  useEffect(() => {
    void refreshStock()
    const timer = setInterval(() => void refreshStock(), POLL_MS)
    return () => clearInterval(timer)
  }, [refreshStock])

  // Копия в localStorage: каталог, журнал и последние известные остатки.
  useEffect(() => {
    if (!data) return
    console.log('сохраняю остатки')
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, [data])

  // Сервер принимает только 1 или -1, поэтому большое количество отправляем по одному.
  const changeShared = useCallback(
    async (id: string, delta: number) => {
      const init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, delta: Math.sign(delta) }),
      }
      writes.current++
      try {
        let last: StockMap | undefined
        for (let left = Math.abs(delta); left > 0; left -= PARALLEL) {
          const batch = Array.from({ length: Math.min(left, PARALLEL) }, () => requestStock(init))
          last = (await Promise.all(batch)).at(-1)
        }
        writes.current++
        // Один запрос: берём его ответ. Несколько: ответы могли прийти не по порядку, перечитываем.
        if (Math.abs(delta) === 1 && last) applyStock(last)
        else await refreshStock()
        setSaveError(null)
        return true
      } catch (e) {
        writes.current++
        setSaveError(`Изменение не сохранено полностью: ${message(e)}`)
        await refreshStock()
        return false
      }
    },
    [applyStock, refreshStock],
  )

  const applyMovement = useCallback(
    (productId: string, type: MovementType, qty: number, note: string) => {
      const product = data?.products.find((p) => p.id === productId)
      if (!product || qty <= 0) return
      if (type === 'out' && qty > product.stock) return
      const delta = type === 'in' ? qty : -qty

      const record = () =>
        setData((prev) =>
          prev
            ? {
                ...prev,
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
            : prev,
        )

      // Товара нет в общей базе (добавлен на этой странице): меняем только здесь.
      if (shared?.[productId] === undefined) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                products: prev.products.map((p) =>
                  p.id === productId ? { ...p, stock: p.stock + delta } : p,
                ),
              }
            : prev,
        )
        record()
        return
      }

      void changeShared(productId, delta).then((ok) => {
        if (ok) record()
      })
    },
    [data, shared, changeShared],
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

  // Сбрасывает только данные этого браузера: общие остатки остаются в базе.
  const reset = useCallback(async () => {
    localStorage.removeItem(STORAGE_KEY)
    setData(null)
    await loadSeed()
  }, [loadSeed])

  const retry = useCallback(() => {
    if (!local) void loadSeed()
    void refreshStock()
  }, [local, loadSeed, refreshStock])

  return {
    data,
    error: seedError ?? stockError,
    syncError: saveError ?? stockError,
    applyMovement,
    addProduct,
    removeProduct,
    reset,
    retry,
  }
}
