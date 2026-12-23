import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type {
  InventorySnapshot,
  MovementType,
  Product,
  ServerMessage,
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

const POLL_MS = 5_000 // опрос, пока WebSocket не подключён
const FALLBACK_MS = 60_000 // редкая сверка на случай пропущенного сообщения
const PING_MS = 30_000 // чтобы простаивающее соединение не закрыли
// Товары, удалённые в этом браузере: из общей базы они не удаляются.
const HIDDEN_KEY = 'warehouse-hidden'

function loadHidden(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

async function requestJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(
    url,
    body === undefined
      ? undefined
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  )
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

function sameStock(a: StockMap, b: StockMap) {
  const keys = Object.keys(b)
  return keys.length === Object.keys(a).length && keys.every((k) => a[k] === b[k])
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'нет связи с сервером')

export type NewProduct = Omit<Product, 'id' | 'sku'>

export function useWarehouse() {
  // Стартовый каталог и журнал живут в этом браузере.
  const [local, setData] = useState<InventorySnapshot | null>(loadSaved)
  // Остатки общие для всех устройств и приходят с сервера.
  const [shared, setShared] = useState<StockMap | null>(null)
  const [seedError, setSeedError] = useState<string | null>(null)
  const [stockError, setStockError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  // Товары из формы «Новый товар»: тоже общие.
  const [added, setAdded] = useState<Product[] | null>(null)
  const [hidden, setHidden] = useState<string[]>(loadHidden)
  // true, пока открыт WebSocket и изменения приходят сами.
  const [live, setLive] = useState(false)
  // Счётчик изменений (своих и пришедших): более ранний ответ сервера уже устарел.
  const writes = useRef(0)

  const addedIds = useMemo(() => new Set(added?.map((p) => p.id)), [added])

  // То, что видит страница: общие новые товары + стартовый каталог, с общими остатками.
  const data = useMemo(() => {
    if (!local || !shared || !added) return null
    const products = [...added, ...local.products.filter((p) => !addedIds.has(p.id))]
      .filter((p) => !hidden.includes(p.id))
      .map((p) => ({ ...p, stock: shared[p.id] ?? p.stock }))
    return { ...local, products }
  }, [local, shared, added, addedIds, hidden])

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

  const refresh = useCallback(async () => {
    const before = writes.current
    try {
      const [stock, products] = await Promise.all([
        requestJson<StockMap>('/api/stock'),
        requestJson<Product[]>('/api/products'),
      ])
      if (writes.current !== before) return
      applyStock(stock)
      setAdded((prev) =>
        prev && JSON.stringify(prev) === JSON.stringify(products) ? prev : products,
      )
      setStockError(null)
    } catch (e) {
      setStockError(message(e))
    }
  }, [applyStock])

  useEffect(() => {
    if (!loadSaved()) void loadSeed()
  }, [loadSeed])

  // Читаем общие остатки и товары при старте и после (пере)подключения, дальше по таймеру.
  useEffect(() => {
    void refresh()
    const timer = setInterval(() => void refresh(), live ? FALLBACK_MS : POLL_MS)
    return () => clearInterval(timer)
  }, [refresh, live])

  // WebSocket: сервер сам присылает изменения с других устройств.
  useEffect(() => {
    let socket: WebSocket
    let reconnect: ReturnType<typeof setTimeout>
    let ping: ReturnType<typeof setInterval>
    let delay = 1_000

    function connect() {
      const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
      socket = new WebSocket(`${protocol}://${location.host}/api/ws`)
      socket.onopen = () => {
        delay = 1_000
        setLive(true)
        ping = setInterval(() => socket.send('ping'), PING_MS)
      }
      socket.onmessage = (event: MessageEvent<string>) => {
        if (event.data === 'pong') return
        const msg = JSON.parse(event.data) as ServerMessage
        if (msg.type === 'stock') {
          writes.current++
          applyStock(msg.stock)
        } else {
          void refresh()
        }
      }
      // Связь пропала: пробуем снова, каждый раз чуть позже (до 30 секунд).
      socket.onclose = () => {
        clearInterval(ping)
        setLive(false)
        reconnect = setTimeout(connect, delay)
        delay = Math.min(delay * 2, 30_000)
      }
    }

    connect()
    return () => {
      clearTimeout(reconnect)
      clearInterval(ping)
      // Без этого закрытие запустило бы переподключение.
      socket.onopen = socket.onmessage = socket.onclose = null
      socket.close()
    }
  }, [applyStock, refresh])

  // Копия в localStorage: каталог, журнал и последние известные остатки.
  // Общие новые товары не копируем: они всегда приходят с сервера.
  useEffect(() => {
    if (!data) return
    console.log('сохраняю остатки')
    const products = data.products.filter((p) => !addedIds.has(p.id))
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, products }))
  }, [data, addedIds])

  useEffect(() => {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden))
  }, [hidden])

  const changeShared = useCallback(
    async (id: string, delta: number) => {
      const mark = ++writes.current
      try {
        const next = await requestJson<StockMap>('/api/stock', { id, delta })
        // Если пока ждали пришли изменения новее, ответ не применяем: их пришлёт сервер.
        if (writes.current === mark) applyStock(next)
        writes.current++
        setSaveError(null)
        return true
      } catch (e) {
        writes.current++
        setSaveError(`Изменение не сохранено: ${message(e)}`)
        await refresh()
        return false
      }
    },
    [applyStock, refresh],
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

      // Товара нет в общей базе (добавлен раньше, только в этом браузере): меняем здесь.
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

  // Новый товар сохраняется в общей базе. Возвращает false, если сохранить не удалось.
  const addProduct = useCallback(async (input: NewProduct): Promise<boolean> => {
    writes.current++
    try {
      const product = await requestJson<Product>('/api/products', input)
      writes.current++
      setShared((prev) => (prev ? { ...prev, [product.id]: product.stock } : prev))
      setAdded((prev) => [product, ...(prev ?? []).filter((p) => p.id !== product.id)])
      if (product.stock > 0) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                movements: [
                  {
                    id: crypto.randomUUID(),
                    productId: product.id,
                    productName: product.name,
                    type: 'in',
                    qty: product.stock,
                    date: new Date().toISOString(),
                    note: 'Начальный остаток',
                  },
                  ...prev.movements,
                ],
              }
            : prev,
        )
      }
      setSaveError(null)
      return true
    } catch (e) {
      writes.current++
      setSaveError(`Товар не сохранён: ${message(e)}`)
      return false
    }
  }, [])

  const removeProduct = useCallback((id: string) => {
    setHidden((prev) => (prev.includes(id) ? prev : [...prev, id]))
    setData((prev) =>
      prev ? { ...prev, products: prev.products.filter((p) => p.id !== id) } : prev,
    )
  }, [])

  // Сбрасывает только данные этого браузера: общие остатки остаются в базе.
  const reset = useCallback(async () => {
    localStorage.removeItem(STORAGE_KEY)
    setHidden([])
    setData(null)
    await loadSeed()
  }, [loadSeed])

  const retry = useCallback(() => {
    if (!local) void loadSeed()
    void refresh()
  }, [local, loadSeed, refresh])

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
