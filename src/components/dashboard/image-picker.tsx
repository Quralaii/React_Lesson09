import { Globe, ScanSearch, Sparkles, Upload, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ProductImage } from '@/components/ProductImage'
import { Button } from '@/components/ui/button'
import { resizeImage } from '@/lib/image'
import { FOUND_IMAGE_NAME } from '../../../shared/types'
import type {
  Category,
  ColorId,
  ImageCheck,
  Product,
  WebImageCandidate,
  WebImageSearch,
} from '../../../shared/types'

const STORED_SIDE = 1024 // такой сохраняем картинку
const AI_SIDE = 511 // модель принимает фото меньше 512×512

type Source = 'upload' | 'enhanced' | 'generated' | 'found'

export interface ImageDraft {
  blob: Blob
  source: Source
  /** Что сказала проверяющая модель. Нет у фото, загруженного как есть. */
  check?: ImageCheck
}

interface Props {
  /** Выбранная, но ещё не сохранённая картинка. */
  value: ImageDraft | null
  onChange: (value: ImageDraft | null) => void
  busy: boolean
  onBusyChange: (busy: boolean) => void
  /** Товар, который меняют: показываем его нынешнюю картинку. */
  product?: Product
  /** Поля формы, по которым рисует Workers AI. */
  subject: { name: string; description: string; category: Category; color?: ColorId }
}

interface Result {
  blob: Blob
  check?: ImageCheck
}

/** Результат проверки приходит в заголовках ответа. */
function readCheck(headers: Headers): ImageCheck | undefined {
  const verdict = headers.get('X-Image-Verdict')
  if (verdict !== 'ok' && verdict !== 'weak' && verdict !== 'skipped') return undefined
  const score = Number(headers.get('X-Image-Score'))
  const note = headers.get('X-Image-Note')
  return {
    verdict,
    tries: Number(headers.get('X-Image-Tries')) || 1,
    ...(score >= 1 && score <= 5 && { score }),
    ...(note && { note: decodeURIComponent(note) }),
  }
}

async function requestDraft(form: FormData): Promise<Result> {
  const res = await fetch('/api/image-draft', { method: 'POST', body: form })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error ?? `HTTP ${res.status}`)
  }
  // Сохраняем то же, что показываем: JPEG не больше STORED_SIDE.
  return { blob: await resizeImage(await res.blob(), STORED_SIDE), check: readCheck(res.headers) }
}

/** Выбранное фото из интернета: сохраняем то же, что показываем, и помечаем его именем файла. */
async function fromCandidate(candidate: WebImageCandidate): Promise<Result> {
  const shown = await (await fetch(candidate.src)).blob()
  const jpeg = await resizeImage(shown, STORED_SIDE)
  return { blob: new File([jpeg], FOUND_IMAGE_NAME, { type: 'image/jpeg' }), check: candidate.check }
}

/** Что написать над сеткой найденных фото. */
function searchText({ query, candidates, chosen }: WebImageSearch) {
  if (candidates.length === 0) {
    return `В Wikimedia Commons по запросу «${query}» ничего не нашлось. Нажмите «Создать по названию», чтобы нарисовать картинку.`
  }
  if (candidates.every((c) => c.check.verdict === 'skipped')) {
    return `ИИ не смог оценить найденные фото (запрос «${query}»): выберите подходящее сами.`
  }
  if (chosen === null) {
    return `Подходящего фото не нашлось: ИИ забраковал все (запрос «${query}»). Можно выбрать любое из них или нажать «Создать по названию», чтобы нарисовать.`
  }
  return `Нашёл в Wikimedia Commons по запросу «${query}» и выбрал лучшее фото. Можно выбрать другое.`
}

/** Одна строка о том, что решила проверяющая модель. */
function checkText({ verdict, score, tries, note }: ImageCheck) {
  const attempts = tries > 1 ? `, нарисовано раз: ${tries}` : ''
  if (verdict === 'ok') return `ИИ проверил картинку: подходит (оценка ${score}/5${attempts}).`
  if (verdict === 'weak') {
    const best = tries > 1 ? ` Это лучшая из ${tries} попыток.` : ''
    return `ИИ проверил картинку и недоволен (оценка ${score}/5)${note ? `: ${note}` : ''}.${best} Можно нарисовать ещё раз или загрузить другую.`
  }
  return 'ИИ не смог проверить картинку: посмотрите на неё сами.'
}

/** Три способа получить картинку. В KV она попадает только после «Сохранить» в форме. */
export function ImagePicker({ value, onChange, busy, onBusyChange, product, subject }: Props) {
  const input = useRef<HTMLInputElement>(null)
  // Загруженный файл: из него делаем и обычную картинку, и копию для улучшения.
  const [photo, setPhoto] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  // Поиск в интернете: найденные фото и номер того, что сейчас выбрано.
  const [web, setWeb] = useState<WebImageSearch | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [action, setAction] = useState<'draw' | 'search'>('draw')

  // Оценка уже сохранённой картинки приходит в заголовках её ответа. null — модель её ещё не смотрела.
  const savedUrl = product?.imageVersion ? `/api/images/${product.id}.${product.imageVersion}` : null
  const [saved, setSaved] = useState<{ url: string; check: ImageCheck | null } | null>(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    if (!savedUrl) return
    let cancelled = false
    fetch(savedUrl)
      .then((res) => {
        if (!cancelled) setSaved({ url: savedUrl, check: readCheck(res.headers) ?? null })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [savedUrl])
  const savedCheck = saved && saved.url === savedUrl ? saved : null
  // Что показать под картинкой: оценка черновика, а если его нет, то сохранённой картинки.
  const shownCheck = (value ? value.check : savedCheck?.check) ?? undefined

  /** Просит модель со зрением оценить картинку, которая уже сохранена. */
  async function checkSaved() {
    if (!product || !savedUrl) return
    setChecking(true)
    setError(null)
    try {
      const res = await fetch('/api/image-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: product.id }),
      })
      const body = (await res.json().catch(() => null)) as { check?: ImageCheck; error?: string } | null
      if (!res.ok || !body?.check) throw new Error(body?.error ?? `HTTP ${res.status}`)
      setSaved({ url: savedUrl, check: body.check })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не получилось проверить')
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (!value) return setPreview(null)
    const url = URL.createObjectURL(value.blob)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [value])

  /** null — картинки нет (например, поиск ничего не выбрал): прежняя остаётся как была. */
  async function run(source: Source, work: () => Promise<Result | null>) {
    onBusyChange(true)
    setError(null)
    // Свою картинку, улучшение или рисунок выбрали вместо найденных: сетку убираем.
    if (source !== 'found') setWeb(null)
    try {
      const result = await work()
      if (result) onChange({ ...result, source })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не получилось')
    } finally {
      setAction('draw')
      onBusyChange(false)
    }
  }

  /** Ищет фото в Wikimedia Commons; модель оценивает их, и лучшее сразу попадает в предпросмотр. */
  function search() {
    setAction('search')
    setWeb(null)
    void run('found', async () => {
      const res = await fetch('/api/image-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: subject.name.trim(),
          description: subject.description.trim(),
          category: subject.category,
        }),
      })
      const body = (await res.json().catch(() => null)) as (Partial<WebImageSearch> & { error?: string }) | null
      if (!res.ok || !body?.candidates || !body.query) throw new Error(body?.error ?? `HTTP ${res.status}`)
      const found = { query: body.query, candidates: body.candidates, chosen: body.chosen ?? null }
      setWeb(found)
      setPicked(found.chosen)
      return found.chosen === null ? null : fromCandidate(found.candidates[found.chosen])
    })
  }

  function pick(index: number) {
    const candidate = web?.candidates[index]
    if (!candidate) return
    void run('found', async () => {
      const result = await fromCandidate(candidate)
      setPicked(index)
      return result
    })
  }

  function upload(file: File) {
    void run('upload', async () => {
      const blob = await resizeImage(file, STORED_SIDE).catch(() => {
        throw new Error('Не удалось прочитать файл. Нужно фото JPG, PNG или WebP.')
      })
      setPhoto(file)
      return { blob }
    })
  }

  function enhance(file: File) {
    void run('enhanced', async () => {
      const form = new FormData()
      form.append('mode', 'enhance')
      form.append('photo', await resizeImage(file, AI_SIDE), 'photo.jpg')
      return requestDraft(form)
    })
  }

  function generate() {
    void run('generated', () => {
      const form = new FormData()
      form.append('mode', 'generate')
      form.append('name', subject.name.trim())
      form.append('description', subject.description.trim())
      form.append('category', subject.category)
      if (subject.color) form.append('color', subject.color)
      return requestDraft(form)
    })
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-start gap-3">
        {preview ? (
          <img
            src={preview}
            alt="Новая картинка товара"
            className="bg-muted size-28 shrink-0 rounded-md object-contain"
          />
        ) : product ? (
          <ProductImage product={product} size="size-28" />
        ) : (
          <div className="bg-muted text-muted-foreground flex size-28 shrink-0 items-center justify-center rounded-md text-xs">
            Нет картинки
          </div>
        )}

        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Файл картинки"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Сбрасываем, чтобы тот же файл можно было выбрать ещё раз.
              e.target.value = ''
              if (file) upload(file)
            }}
          />
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            <Upload className="size-4" />
            Загрузить свою
          </Button>
          {photo && value && (value.source === 'upload' || value.source === 'enhanced') && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => enhance(photo)}>
              <Wand2 className="size-4" />
              {value.source === 'enhanced' ? 'Улучшить ещё раз' : 'Улучшить через ИИ'}
            </Button>
          )}
          {photo && value?.source === 'enhanced' && (
            <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => upload(photo)}>
              Вернуть моё фото
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || subject.name.trim() === ''}
            onClick={search}
          >
            <Globe className="size-4" />
            {web ? 'Найти ещё раз' : 'Найти в интернете'}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || subject.name.trim() === ''}
            onClick={generate}
          >
            <Sparkles className="size-4" />
            {value?.source === 'generated' ? 'Нарисовать ещё раз' : 'Создать по названию'}
          </Button>
          {!value && savedCheck && !savedCheck.check && (
            <Button type="button" size="sm" variant="outline" disabled={busy || checking} onClick={checkSaved}>
              <ScanSearch className="size-4" />
              {checking ? 'Проверяю…' : 'Проверить картинку'}
            </Button>
          )}
          {value && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setPhoto(null)
                setWeb(null)
                setError(null)
                onChange(null)
              }}
            >
              Отменить картинку
            </Button>
          )}
        </div>
      </div>

      <p className="text-muted-foreground text-xs" aria-live="polite">
        {busy
          ? action === 'search'
            ? 'Ищу фото в интернете и проверяю их, это может занять до минуты…'
            : 'Рисую и проверяю картинку, это может занять до минуты…'
          : value
            ? 'Это предпросмотр: картинка сохранится после кнопки «Сохранить».'
            : 'Для рисования нужны название и, по желанию, описание.'}
      </p>
      {web && !busy && (
        <div className="grid gap-2">
          <p className="text-muted-foreground text-xs">{searchText(web)}</p>
          {web.candidates.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {web.candidates.map((c, i) => (
                <li key={c.page}>
                  <button
                    type="button"
                    aria-pressed={picked === i}
                    aria-label={`Фото «${c.title}», оценка ${c.check.score ?? 'нет'}`}
                    title={c.check.note}
                    className={`grid w-full gap-1 rounded-md border p-1 text-left ${
                      picked === i && value?.source === 'found' ? 'border-primary ring-primary ring-2' : ''
                    }`}
                    onClick={() => pick(i)}
                  >
                    <img src={c.src} alt={c.title} className="bg-muted aspect-square w-full rounded object-contain" />
                    <span
                      className={`text-xs font-medium ${c.check.verdict === 'ok' ? '' : 'text-destructive'}`}
                    >
                      {c.check.score ? `${c.check.score}/5` : 'не оценено'}
                      {picked === i && value?.source === 'found' && ' · выбрано'}
                    </span>
                    {c.check.note && (
                      <span className="text-muted-foreground line-clamp-2 text-[11px] leading-tight">{c.check.note}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {value?.source === 'found' && picked !== null && web.candidates[picked] && (
            <p className="text-muted-foreground text-xs">
              Источник:{' '}
              <a
                href={web.candidates[picked].page}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2"
              >
                Wikimedia Commons
              </a>
              {web.candidates[picked].license && `, лицензия ${web.candidates[picked].license}`}
            </p>
          )}
        </div>
      )}
      {!busy && shownCheck && (
        <p className={shownCheck.verdict === 'weak' ? 'text-destructive text-xs' : 'text-muted-foreground text-xs'}>
          {checkText(shownCheck)}
        </p>
      )}
      {!value && savedCheck && !savedCheck.check && !checking && (
        <p className="text-muted-foreground text-xs">Модель со зрением ещё не оценивала эту картинку.</p>
      )}
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  )
}
