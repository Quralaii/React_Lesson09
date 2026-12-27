import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type {
  ImageCredit,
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
async function requestJson<T>(
  url: string,
  body?: unknown,
  method = body === undefined ? 'GET' : 'POST',
): Promise<T> {
  const res = await fetch(url, {
    method,
    // Для формы с файлом заголовок Content-Type браузер ставит сам.
    ...(body instanceof FormData
      ? { body }
      : body !== undefined && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return (await res.json()) as T
}

function sameStock(a: StockMap, b: StockMap) {
  const keys = Object.keys(b)
  return keys.length === Object.keys(a).length && keys.every((k) => a[k] === b[k])
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'нет связи с сервером')

export type NewProduct = Omit<Product, 'id' | 'sku' | 'imageVersion'>
/** Изменения товара: остаток передаём, только если его поменяли. */
export type ProductChanges = Omit<NewProduct, 'stock'> & { stock?: number }

/** Новая картинка товара и, если она из интернета, подпись к ней. */
export interface ImageUpload {
  blob: Blob
  credit?: ImageCredit
}

/** Поля товара как есть, а с картинкой — формой: product (JSON), image и credit. */
function productBody(fields: object, image?: ImageUpload) {
  if (!image) return fields
  const form = new FormData()
  form.append('product', JSON.stringify(fields))
  form.append('image', image.blob, 'image.jpg')
  if (image.credit) form.append('credit', JSON.stringify(image.credit))
  return form
}

export function useWarehouse() {
  // Журнал операций живёт в этом браузере.
  const [local, setData] = useState<InventorySnapshot | null>(loadSaved)
  // Остатки и товары общие для всех устройств и приходят с сервера.
  const [shared, setShared] = useState<StockMap | null>(null)
  const [catalog, setCatalog] = useState<Product[] | null>(null)
  const [seedError, setSeedError] = useState<string | null>(null)
  const [stockError, setStockError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  // true, пока открыт WebSocket и изменения приходят сами.
  const [live, setLive] = useState(false)
  // Счётчик изменений (своих и пришедших): более ранний ответ сервера уже устарел.
  const writes = useRef(0)

  // То, что видит страница: общие товары с общими остатками и свой журнал.
  const data = useMemo(() => {
    if (!local || !shared || !catalog) return null
    const products = catalog.map((p) => ({ ...p, stock: shared[p.id] ?? p.stock }))
    return { ...local, products }
  }, [local, shared, catalog])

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
      setCatalog((prev) =>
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

  // Копия в localStorage: товары с последними остатками и журнал.
  useEffect(() => {
    if (!data) return
    console.log('сохраняю остатки')
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, [data])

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

  /** Добавляет операцию в журнал этого браузера. */
  const record = useCallback(
    (product: Product, type: MovementType, qty: number, note: string) => {
      setData((prev) =>
        prev
          ? {
              ...prev,
              movements: [
                {
                  id: crypto.randomUUID(),
                  productId: product.id,
                  productName: product.name,
                  type,
                  qty,
                  date: new Date().toISOString(),
                  note,
                },
                ...prev.movements,
              ],
            }
          : prev,
      )
    },
    [],
  )

  const applyMovement = useCallback(
    (productId: string, type: MovementType, qty: number, note: string) => {
      const product = data?.products.find((p) => p.id === productId)
      if (!product || qty <= 0) return
      if (type === 'out' && qty > product.stock) return
      const delta = type === 'in' ? qty : -qty

      void changeShared(productId, delta).then((ok) => {
        if (ok) record(product, type, qty, note.trim() || (type === 'in' ? 'Приход' : 'Расход'))
      })
    },
    [data, changeShared, record],
  )

  /** Кладёт сохранённый товар в список, не дожидаясь рассылки с сервера. */
  const put = useCallback((product: Product) => {
    setShared((prev) => (prev ? { ...prev, [product.id]: product.stock } : prev))
    setCatalog((prev) =>
      prev?.some((p) => p.id === product.id)
        ? prev.map((p) => (p.id === product.id ? product : p))
        : [product, ...(prev ?? [])],
    )
  }, [])

  // Новый товар сохраняется в общей базе. Возвращает false, если сохранить не удалось.
  const addProduct = useCallback(
    async (input: NewProduct, image?: ImageUpload): Promise<boolean> => {
      writes.current++
      try {
        const product = await requestJson<Product>('/api/products', productBody(input, image))
        writes.current++
        put(product)
        if (product.stock > 0) record(product, 'in', product.stock, 'Начальный остаток')
        setSaveError(null)
        return true
      } catch (e) {
        writes.current++
        setSaveError(`Товар не сохранён: ${message(e)}`)
        return false
      }
    },
    [put, record],
  )

  const updateProduct = useCallback(
    async (id: string, changes: ProductChanges, image?: ImageUpload): Promise<boolean> => {
      const before = shared?.[id]
      writes.current++
      try {
        const url = `/api/products/${id}`
        const product = await requestJson<Product>(url, productBody(changes, image), 'PUT')
        writes.current++
        put(product)
        // Ручное исправление остатка тоже попадает в журнал.
        if (changes.stock !== undefined && before !== undefined && changes.stock !== before) {
          const delta = changes.stock - before
          record(product, delta > 0 ? 'in' : 'out', Math.abs(delta), 'Исправление остатка')
        }
        setSaveError(null)
        return true
      } catch (e) {
        writes.current++
        setSaveError(`Изменения не сохранены: ${message(e)}`)
        await refresh()
        return false
      }
    },
    [shared, put, record, refresh],
  )

  // Удаление общее: товар пропадает на всех устройствах.
  const removeProduct = useCallback(
    async (id: string) => {
      writes.current++
      try {
        await requestJson(`/api/products/${id}`, undefined, 'DELETE')
        writes.current++
        setCatalog((prev) => prev?.filter((p) => p.id !== id) ?? prev)
        setSaveError(null)
      } catch (e) {
        writes.current++
        setSaveError(`Товар не удалён: ${message(e)}`)
        await refresh()
      }
    },
    [refresh],
  )

  // Сбрасывает только данные этого браузера: общие остатки остаются в базе.
  const reset = useCallback(async () => {
    localStorage.removeItem(STORAGE_KEY)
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
    updateProduct,
    removeProduct,
    reset,
    retry,
  }
}
