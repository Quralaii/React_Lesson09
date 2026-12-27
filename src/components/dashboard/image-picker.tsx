import { Globe, ScanSearch, Sparkles, Upload, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ImageSource } from '@/components/ImageSource'
import { ProductImage } from '@/components/ProductImage'
import { Button } from '@/components/ui/button'
import { resizeImage } from '@/lib/image'
import { readCredit } from '@/lib/image-credit'
import type {
  Category,
  ColorId,
  ImageCheck,
  ImageCredit,
  Product,
  WebImageCandidate,
  WebImageSearch,
} from '../../../shared/types'
import { BeforeAfter, FoundGrid } from './found-photos'

const STORED_SIDE = 1024 // такой сохраняем картинку
const AI_SIDE = 511 // модель принимает фото меньше 512×512

type Source = 'upload' | 'enhanced' | 'generated' | 'found'

export interface ImageDraft {
  blob: Blob
  source: Source
  /** Что сказала проверяющая модель. Нет у фото, загруженного как есть. */
  check?: ImageCheck
  /** Автор и лицензия, если фото найдено в интернете. */
  credit?: ImageCredit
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
  credit?: ImageCredit
}

/** Найденное фото и его улучшенная версия. Адреса — data:, их не нужно освобождать. */
interface Improved {
  before: Result
  after: Result
  beforeUrl: string
  afterUrl: string
  use: 'before' | 'after'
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

/** Выбранное фото из интернета: сохраняем то же, что показываем, вместе с подписью. */
async function fromCandidate(candidate: WebImageCandidate): Promise<Result> {
  const shown = await (await fetch(candidate.src)).blob()
  return { blob: await resizeImage(shown, STORED_SIDE), check: candidate.check, credit: candidate.credit }
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Не удалось прочитать картинку'))
    reader.readAsDataURL(blob)
  })
}

/** Модель убирает лишний фон и выравнивает свет. Проверка сравнивает результат с оригиналом: тот ли это товар. */
async function enhanceResult(before: Result): Promise<Result> {
  const form = new FormData()
  form.append('mode', 'enhance')
  form.append('photo', await resizeImage(before.blob, AI_SIDE), 'photo.jpg')
  const after = await requestDraft(form)
  // Подпись остаётся, но с пометкой: фото изменено.
  return { ...after, ...(before.credit && { credit: { ...before.credit, edited: true } }) }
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
  // Улучшение выбранного фото: «до», «после» и то, что сохранится.
  const [improved, setImproved] = useState<Improved | null>(null)
  const [action, setAction] = useState<'draw' | 'search' | 'enhance'>('draw')

  // Оценка уже сохранённой картинки приходит в заголовках её ответа. null — модель её ещё не смотрела.
  const savedUrl = product?.imageVersion ? `/api/images/${product.id}.${product.imageVersion}` : null
  const [saved, setSaved] = useState<{ url: string; check: ImageCheck | null; credit: ImageCredit | null } | null>(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    if (!savedUrl) return
    let cancelled = false
    fetch(savedUrl)
      .then((res) => {
        if (!cancelled) {
          setSaved({ url: savedUrl, check: readCheck(res.headers) ?? null, credit: readCredit(res.headers) })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [savedUrl])
  const savedCheck = saved && saved.url === savedUrl ? saved : null
  // Что показать под картинкой: оценка черновика, а если его нет, то сохранённой картинки.
  const shownCheck = (value ? value.check : savedCheck?.check) ?? undefined
  // Подпись к тому, что видно сейчас: к новому фото из интернета или к сохранённой картинке.
  const shownCredit = (value ? value.credit : savedCheck?.credit) ?? undefined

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
      setSaved((prev) => ({ url: savedUrl, check: body.check!, credit: prev?.credit ?? null }))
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
    if (source !== 'found') {
      setWeb(null)
      setImproved(null)
    }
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

  /**
   * Модель улучшает выбранное фото: чистый фон и ровный свет. Возвращает то, что пойдёт в предпросмотр:
   * «после», если проверка подтвердила, что товар тот же, иначе оригинал. Не вышло — остаётся оригинал.
   */
  async function improve(before: Result, beforeUrl: string): Promise<Result> {
    setAction('enhance')
    try {
      const after = await enhanceResult(before)
      const use = after.check?.verdict === 'ok' ? 'after' : 'before'
      setImproved({ before, after, beforeUrl, afterUrl: await toDataUrl(after.blob), use })
      return use === 'after' ? after : before
    } catch (e) {
      setImproved(null)
      setError(`Фото выбрано, но улучшить не получилось: ${e instanceof Error ? e.message : 'ошибка'}`)
      return before
    }
  }

  /** Кнопка «Улучшить фон и свет» для фото, которое выбрали вручную (или чтобы улучшить ещё раз). */
  function improveSelected() {
    const candidate = picked === null ? undefined : web?.candidates[picked]
    if (!candidate) return
    const before = improved?.before ?? (value && { blob: value.blob, check: value.check, credit: value.credit })
    if (!before) return
    void run('found', () => improve(before, candidate.src))
  }

  /** Что сохранится: оригинал или улучшенная версия. */
  function choose(use: 'before' | 'after') {
    if (!improved) return
    setImproved({ ...improved, use })
    onChange({ ...(use === 'after' ? improved.after : improved.before), source: 'found' })
  }

  /** Ищет фото в Wikimedia Commons; модель оценивает их, лучшее выбирается и сразу улучшается. */
  function search() {
    setAction('search')
    setWeb(null)
    setImproved(null)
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
      if (found.chosen === null) return null
      const best = found.candidates[found.chosen]
      return improve(await fromCandidate(best), best.src)
    })
  }

  function pick(index: number) {
    const candidate = web?.candidates[index]
    if (!candidate) return
    void run('found', async () => {
      const result = await fromCandidate(candidate)
      setPicked(index)
      // У другого фото своё улучшение: прежнее «до/после» больше не относится к выбранному.
      setImproved(null)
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
          {value?.source === 'found' && picked !== null && web && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={improveSelected}>
              <Wand2 className="size-4" />
              {improved ? 'Улучшить ещё раз' : 'Улучшить фон и свет'}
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
                setImproved(null)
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
            ? 'Ищу фото в интернете, проверяю их и улучшаю лучшее, это может занять до минуты…'
            : action === 'enhance'
              ? 'Улучшаю фото: чистый фон и ровный свет…'
              : 'Рисую и проверяю картинку, это может занять до минуты…'
          : value
            ? 'Это предпросмотр: картинка сохранится после кнопки «Сохранить».'
            : 'Для рисования нужны название и, по желанию, описание.'}
      </p>
      {web && !busy && (
        <div className="grid gap-2">
          <p className="text-muted-foreground text-xs">{searchText(web)}</p>
          {web.candidates.length > 0 && (
            <FoundGrid
              candidates={web.candidates}
              picked={value?.source === 'found' ? picked : null}
              onPick={pick}
            />
          )}
          {improved && value?.source === 'found' && (
            <BeforeAfter
              beforeUrl={improved.beforeUrl}
              afterUrl={improved.afterUrl}
              afterCheck={improved.after.check}
              use={improved.use}
              onUse={choose}
            />
          )}
        </div>
      )}
      {!busy && shownCredit && <ImageSource credit={shownCredit} />}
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
