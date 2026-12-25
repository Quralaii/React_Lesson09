import { Sparkles, Upload, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { ProductImage } from '@/components/ProductImage'
import { Button } from '@/components/ui/button'
import { resizeImage } from '@/lib/image'
import type { Category, ColorId, Product } from '../../../shared/types'

const STORED_SIDE = 1024 // такой сохраняем картинку
const AI_SIDE = 511 // модель принимает фото меньше 512×512

type Source = 'upload' | 'enhanced' | 'generated'

export interface ImageDraft {
  blob: Blob
  source: Source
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

async function requestDraft(form: FormData): Promise<Blob> {
  const res = await fetch('/api/image-draft', { method: 'POST', body: form })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error ?? `HTTP ${res.status}`)
  }
  // Сохраняем то же, что показываем: JPEG не больше STORED_SIDE.
  return resizeImage(await res.blob(), STORED_SIDE)
}

/** Три способа получить картинку. В KV она попадает только после «Сохранить» в форме. */
export function ImagePicker({ value, onChange, busy, onBusyChange, product, subject }: Props) {
  const input = useRef<HTMLInputElement>(null)
  // Загруженный файл: из него делаем и обычную картинку, и копию для улучшения.
  const [photo, setPhoto] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  useEffect(() => {
    if (!value) return setPreview(null)
    const url = URL.createObjectURL(value.blob)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [value])

  async function run(source: Source, work: () => Promise<Blob>) {
    onBusyChange(true)
    setError(null)
    try {
      onChange({ blob: await work(), source })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не получилось')
    } finally {
      onBusyChange(false)
    }
  }

  function upload(file: File) {
    void run('upload', async () => {
      const blob = await resizeImage(file, STORED_SIDE).catch(() => {
        throw new Error('Не удалось прочитать файл. Нужно фото JPG, PNG или WebP.')
      })
      setPhoto(file)
      return blob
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
          {photo && value && value.source !== 'generated' && (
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
            onClick={generate}
          >
            <Sparkles className="size-4" />
            {value?.source === 'generated' ? 'Нарисовать ещё раз' : 'Создать по названию'}
          </Button>
          {value && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setPhoto(null)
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
          ? 'Готовлю картинку…'
          : value
            ? 'Это предпросмотр: картинка сохранится после кнопки «Сохранить».'
            : 'Для рисования нужны название и, по желанию, описание.'}
      </p>
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  )
}
