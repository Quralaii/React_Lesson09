# Склад магазина — дашборд

Vite 8 + React 19 + TypeScript + Tailwind 4 + shadcn/ui, Worker на Cloudflare
(`@cloudflare/vite-plugin`).

## Возможности

- KPI: число позиций, единиц на складе, стоимость остатков, товары к пополнению
- Графики: приход/расход за 14 дней, стоимость остатков по категориям
- Таблица товаров: поиск, фильтры по категории и остатку, статусы
- Операции прихода и расхода (нельзя списать больше остатка), журнал последних операций
- Сроки годности: просроченные товары и те, что истекают в течение 30 дней
  (карточки KPI, список со списанием, колонка и фильтр в таблице)
- Добавление и удаление товаров, светлая/тёмная тема

## Как устроены данные

Worker отдаёт начальные демо-данные на `GET /api/inventory`
(`worker/seed.ts`). После первой загрузки состояние склада хранится в `localStorage`
браузера (ключ `warehouse-v4`), кнопка «Сбросить демо» загружает данные заново.
Общей базы данных нет: у каждого пользователя свой склад.

## Компоненты: children и контролируемые поля

- `Panel` (`components/dashboard/panel.tsx`) — карточка с заголовком, тело передаётся как `children`
- `FormField` — подпись + поле + ошибка, само поле передаётся как `children`
- `Kpi` в `kpi-cards.tsx` — пояснение под значением передаётся как `children`
- `SearchInput` и `FilterSelect` — контролируемые поля: значение хранит родитель
  (`value` + `onChange`), например фильтры в `ProductsTable`

## Дерево компонентов

```
App                      состояние: useWarehouse, move
├─ Header                каркас, children = кнопки справа
│  ├─ Button «Сбросить демо»
│  ├─ AddProductDialog   состояние: open
│  │  └─ ProductForm     состояние: поля формы
│  │     └─ FormField → Input / FilterSelect   (контролируемые поля)
│  └─ ThemeToggle
├─ Main                  каркас, children = основное содержимое
│  ├─ KpiCards → Kpi × 6                 (children = пояснение)
│  ├─ MovementsChart → Panel             (children = график)
│  ├─ CategoryChart → Panel
│  ├─ ProductsTable      состояние: query, category, status
│  │  └─ Panel (toolbar: SearchInput, FilterSelect × 2; children: Table → ExpiryCell)
│  ├─ ExpiryCard → Panel
│  ├─ LowStockCard → Panel
│  └─ RecentMovements → Panel
├─ Footer                каркас
└─ MovementDialog        состояние: qty, note
   └─ FormField × 2 → Input
```

## Скрипты

- `npm run dev` — dev-сервер (фронтенд + Worker)
- `npm run build` — проверка типов и сборка в `.cloudflare/output`
- `npm run lint` — oxlint

## Структура

- `src/` — React-приложение (`components/dashboard`, `hooks`, `lib`)
- `shared/types.ts` — типы, общие для фронтенда и Worker
- `worker/` — Worker (`index.ts`, `seed.ts`)
- `cloudflare.config.ts` — конфиг Worker и статических ассетов

## Деплой (Cloudflare Workers Builds)

- Build command: `npm run build`
- Deploy command: `npx cf deploy --prebuilt`

Валюта (₸) меняется в `src/lib/format.ts`.
