export const CATEGORIES = [
  'Напитки',
  'Бакалея',
  'Молочные',
  'Снеки',
  'Бытовая химия',
] as const

export type Category = (typeof CATEGORIES)[number]

// Цвета упаковки для новых товаров. id — английское слово, оно уходит в запрос к Workers AI.
export const COLORS = [
  { id: 'red', label: 'Красный', hex: '#ef4444' },
  { id: 'orange', label: 'Оранжевый', hex: '#f97316' },
  { id: 'yellow', label: 'Жёлтый', hex: '#facc15' },
  { id: 'green', label: 'Зелёный', hex: '#22c55e' },
  { id: 'blue', label: 'Синий', hex: '#3b82f6' },
  { id: 'purple', label: 'Фиолетовый', hex: '#8b5cf6' },
  { id: 'pink', label: 'Розовый', hex: '#ec4899' },
  { id: 'brown', label: 'Коричневый', hex: '#92400e' },
  { id: 'white', label: 'Белый', hex: '#ffffff' },
] as const

export type ColorId = (typeof COLORS)[number]['id']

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
  /** Цвет упаковки. Есть только у товаров, добавленных через форму. */
  color?: ColorId
  description?: string
  /** Растёт при перерисовке картинки, чтобы браузер не показывал старую. */
  imageVersion?: number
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

/** Одна запись журнала помощника: какая функция вызвана и что вернула. */
export interface AssistantCall {
  function: string
  /** Аргументы так, как их прислала модель. */
  arguments: unknown
  /** Сколько товаров нашлось. Нет, если вызов не удался. */
  found?: number
  error?: string
}

/** Ответ POST /api/assistant. */
export interface AssistantReply {
  answer: string
  /** Товары, которые нашла функция: по ним названия в ответе становятся ссылками. */
  products: { id: string; name: string }[]
  /** Только выполненные вызовы функции: их не больше трёх. */
  log: AssistantCall[]
  /** Сколько вызовов отклонено из-за лимита на вопрос. */
  skipped: number
}

/** Откуда взята картинка. Хранится в KV рядом с ней и показывается подписью. */
export interface ImageCredit {
  /** Имя файла на Wikimedia Commons, например «Orange juice 1.jpg». Ссылку на страницу файла строит commonsUrl. */
  file: string
  author?: string
  /** Например «CC BY-SA 4.0». */
  license?: string
  /** Фото потом обработала модель (фон и свет): лицензии Creative Commons просят отмечать изменения. */
  edited?: boolean
}

/** Страница файла на Commons: там автор и условия использования. Адрес всегда на commons.wikimedia.org. */
export const commonsUrl = (file: string) =>
  `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`

/** Одно фото из Wikimedia Commons с оценкой модели. */
export interface WebImageCandidate {
  /** Название файла без расширения: для подписи в сетке. */
  title: string
  credit: ImageCredit
  /** Уменьшенная копия как data: URL. */
  src: string
  check: ImageCheck
}

/** Ответ POST /api/image-search. */
export interface WebImageSearch {
  /** Английский запрос, который составила модель. */
  query: string
  candidates: WebImageCandidate[]
  /** Номер лучшего фото среди candidates. null — ни одно не подошло. */
  chosen: number | null
}

/** Результат проверки картинки моделью со зрением. */
export interface ImageCheck {
  /** ok — подходит, weak — лучшее из попыток, но с замечаниями, skipped — проверить не удалось. */
  verdict: 'ok' | 'weak' | 'skipped'
  /** Оценка 1–5. */
  score?: number
  /** Сколько раз рисовали. */
  tries: number
  /** Что не так, по мнению проверяющей модели. */
  note?: string
}
