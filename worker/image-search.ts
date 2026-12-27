// POST /api/image-search { name, category, description? }: ищет фото товара в Wikimedia Commons.
// 1) модель переводит название в короткий английский запрос; 2) Commons отдаёт до 5 фото (ключ не нужен);
// 3) модель со зрением оценивает каждое, лучшее выбирается. Ничего не сохраняется: выбор делают в редакторе.
import { CATEGORIES } from '../shared/types'
import type { ImageCheck, WebImageCandidate, WebImageSearch } from '../shared/types'
import type { Env } from './env'
import { DAILY_LIMIT, takeAttempt, toEnglish, withoutWeight } from './generate-image'
import { errorResponse, jsonResponse } from './http'
import { sniffImage } from './image-file'
import { dataUrl, rank, type Review, reviewImage, toCheck } from './image-review'

const COMMONS_API = 'https://commons.wikimedia.org/w/api.php'
// Wikimedia просит представляться; контактов владельца здесь нет и быть не должно.
const USER_AGENT = 'WarehouseDemo/1.0 (learning project)'
const MAX_PHOTOS = 5
const THUMB_WIDTH = 400
const MAX_BYTES = 600_000
const TIMEOUT_MS = 60_000
const MODEL = '@cf/google/gemma-4-26b-a4b-it'

/** Оставляем только латиницу и цифры: запрос уходит во внешний сервис. */
const tidy = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)

/** Gemma переводит название в запрос из 1–4 английских слов. Не вышло — запасной перевод. */
async function englishQuery(env: Env, name: string): Promise<string> {
  const clean = withoutWeight(name)
  try {
    const out = (await env.AI.run(MODEL, {
      messages: [
        {
          role: 'user',
          content:
            'Переведи название товара из магазина в короткий поисковый запрос по-английски, ' +
            'чтобы найти его фотографию. 1–4 слова: сам товар без веса, объёма и марки. ' +
            `Название: «${clean}». Ответь только запросом, без кавычек и пояснений.`,
        },
      ],
      chat_template_kwargs: { enable_thinking: false },
      max_completion_tokens: 30,
      temperature: 0,
    })) as ChatCompletionsOutput
    const query = tidy(out.choices[0]?.message?.content ?? '')
    if (query) return query
  } catch (e) {
    console.error('Запрос не составлен, берём перевод:', e)
  }
  return tidy(await toEnglish(env, clean).catch(() => ''))
}

interface Photo {
  title: string
  page: string
  license?: string
  thumb: string
}

interface CommonsPage {
  index?: number
  title?: string
  imageinfo?: {
    thumburl?: string
    descriptionurl?: string
    mime?: string
    width?: number
    height?: number
    extmetadata?: { LicenseShortName?: { value?: string } }
  }[]
}

const isHttps = (url: string | undefined, ...hosts: string[]): url is string => {
  try {
    const u = new URL(url ?? '')
    return u.protocol === 'https:' && hosts.includes(u.hostname)
  } catch {
    return false
  }
}

/** Commons не смог ответить: перегружен или упал. Это не то же самое, что «ничего не нашлось». */
class CommonsBusy extends Error {
  constructor(code?: string) {
    super(`Commons: ${code ?? 'ошибка'}`)
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Один запрос к Commons. Он иногда отвечает «поиск перегружен»: это не «ничего не нашлось», повторяем. */
async function askCommons(params: URLSearchParams): Promise<CommonsPage[]> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${COMMONS_API}?${params}`, { headers: { 'User-Agent': USER_AGENT } })
    if (!res.ok) throw new CommonsBusy(`HTTP ${res.status}`)
    const body = (await res.json()) as { error?: { code?: string }; query?: { pages?: CommonsPage[] } }
    if (!body.error) return body.query?.pages ?? []
    if (attempt >= 7) throw new CommonsBusy(body.error.code)
    await sleep(700)
  }
}

/** Берёт у Commons файлы по запросу-генератору и оставляет подходящие по типу и размеру (до 20). */
async function commonsPhotos(generator: Record<string, string>): Promise<Photo[]> {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    ...generator,
    prop: 'imageinfo',
    iiprop: 'url|mime|size|extmetadata',
    iiurlwidth: String(THUMB_WIDTH),
    iiextmetadatafilter: 'LicenseShortName',
  })
  return (await askCommons(params))
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .flatMap((page): Photo[] => {
      const info = page.imageinfo?.[0]
      if (!info || !page.title) return []
      // Адреса берём только у Wikimedia: данные из ответа API — не повод ходить куда попало.
      if (!isHttps(info.thumburl, 'upload.wikimedia.org', 'thumb.wikimedia.org')) return []
      if (!isHttps(info.descriptionurl, 'commons.wikimedia.org')) return []
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(info.mime ?? '')) return []
      if ((info.width ?? 0) < 200 || (info.height ?? 0) < 200) return []
      return [
        {
          title: page.title.replace(/^File:/, '').replace(/\.\w{3,4}$/, '').replace(/_/g, ' ').slice(0, 120),
          page: info.descriptionurl,
          license: info.extmetadata?.LicenseShortName?.value?.slice(0, 60),
          thumb: info.thumburl,
        },
      ]
    })
}

/** Поиск по тексту. Он у Commons часто «перегружен». */
const searchCommons = (query: string) =>
  commonsPhotos({
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: '20',
  })

/** Файлы из категории Commons, например Category:Yogurt. Это дешёвый запрос, он работает, когда поиск перегружен. */
const categoryPhotos = (noun: string) =>
  commonsPhotos({
    generator: 'categorymembers',
    gcmtitle: `Category:${noun.charAt(0).toUpperCase()}${noun.slice(1)}`,
    gcmtype: 'file',
    gcmlimit: '20',
  })

/** Сначала поиск по всему запросу, потом по последнему слову (обычно это сам товар), потом категория. */
async function lookup(query: string): Promise<Photo[]> {
  const noun = query.split(' ').at(-1) ?? query
  const steps = [
    { search: true, run: () => searchCommons(query) },
    ...(noun === query ? [] : [{ search: true, run: () => searchCommons(noun) }]),
    { search: false, run: () => categoryPhotos(noun) },
  ]
  let failure: unknown
  let searched = false
  for (const step of steps) {
    try {
      const photos = await step.run()
      if (photos.length > 0) return photos
      // «Пусто» от поиска — настоящий ответ. Пустая категория ничего не говорит: она просто может не существовать.
      if (step.search) searched = true
    } catch (e) {
      failure = e
    }
  }
  if (!searched && failure) throw failure
  return []
}

/** Commons находит файлы и по описанию, и по случайным совпадениям. Берём те, у которых слова запроса есть в названии. */
function bestTitles(photos: Photo[], query: string): Photo[] {
  const words = query.split(' ')
  const hits = (p: Photo) => words.filter((w) => p.title.toLowerCase().includes(w)).length
  // Сортировка стабильная: при равенстве остаётся порядок Commons.
  return [...photos].sort((a, b) => hits(b) - hits(a)).slice(0, MAX_PHOTOS)
}

async function download(photo: Photo): Promise<{ photo: Photo; bytes: Uint8Array; type: string } | null> {
  try {
    const res = await fetch(photo.thumb, { headers: { 'User-Agent': USER_AGENT } })
    if (!res.ok) return null
    const bytes = new Uint8Array(await res.arrayBuffer())
    const type = sniffImage(bytes)
    return type && bytes.length <= MAX_BYTES ? { photo, bytes, type } : null
  } catch {
    return null
  }
}

async function findImages(
  env: Env,
  subject: { name: string; category: string; description?: string },
): Promise<WebImageSearch> {
  const query = await englishQuery(env, subject.name)
  if (!query) throw new Error('Не получилось составить запрос')

  const photos = (await Promise.all(bestTitles(await lookup(query), query).map(download))).filter((p) => p !== null)
  // Оцениваем все сразу: подряд пять запросов к модели ждали бы слишком долго.
  const reviews: (Review | null)[] = await Promise.all(
    photos.map((p) => reviewImage(env, p.bytes, p.type, { subject, found: true })),
  )

  const candidates: WebImageCandidate[] = photos.map(({ photo, bytes, type }, i) => {
    const check: ImageCheck = toCheck(reviews[i], 1)
    return {
      title: photo.title,
      page: photo.page,
      ...(photo.license && { license: photo.license }),
      src: dataUrl(bytes, type),
      check,
    }
  })

  // Лучшее из подошедших; при равенстве выше то, что Commons считает более подходящим (оно раньше).
  let chosen: number | null = null
  reviews.forEach((review, i) => {
    if (review?.ok && (chosen === null || rank(review) > rank(reviews[chosen]))) chosen = i
  })
  return { query, candidates, chosen }
}

export async function handleImageSearch(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return errorResponse(405, 'Поддерживается только POST')

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const description = typeof body?.description === 'string' ? body.description.trim() : ''
  const category = CATEGORIES.find((c) => c === body?.category)
  if (!name || name.length > 100 || description.length > 500 || !category) {
    return errorResponse(400, 'Не заполнены название и категория')
  }

  if (!(await takeAttempt(env.DB))) {
    return errorResponse(429, `Лимит обращений к ИИ на сегодня исчерпан (${DAILY_LIMIT})`)
  }

  try {
    const result = await Promise.race([
      findImages(env, { name, category, ...(description && { description }) }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS)),
    ])
    return jsonResponse(result)
  } catch (e) {
    console.error('Поиск картинок не удался:', e)
    if (e instanceof CommonsBusy) {
      return errorResponse(503, 'Wikimedia Commons сейчас перегружен. Попробуйте ещё раз через минуту или нарисуйте картинку.')
    }
    return errorResponse(502, 'Не получилось найти картинки. Попробуйте ещё раз или нарисуйте.')
  }
}
