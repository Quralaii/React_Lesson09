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
браузера (ключ `warehouse-v2`), кнопка «Сбросить демо» загружает данные заново.
Общей базы данных нет: у каждого пользователя свой склад.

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
