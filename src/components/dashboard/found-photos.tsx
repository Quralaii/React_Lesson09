import { cn } from '@/lib/utils'
import type { ImageCheck, WebImageCandidate } from '../../../shared/types'

const scoreText = (check: ImageCheck) => (check.score ? `${check.score}/5` : 'не оценено')

/** Сетка найденных фото с оценками: выбранное выделено, любое другое выбирается кликом. */
export function FoundGrid({
  candidates,
  picked,
  onPick,
}: {
  candidates: WebImageCandidate[]
  /** Номер выбранного фото, если оно сейчас в предпросмотре. */
  picked: number | null
  onPick: (index: number) => void
}) {
  return (
    <ul className="grid grid-cols-3 gap-2">
      {candidates.map((c, i) => (
        <li key={c.credit.file}>
          <button
            type="button"
            aria-pressed={picked === i}
            aria-label={`Фото «${c.title}», оценка ${c.check.score ?? 'нет'}`}
            title={c.check.note}
            className={cn(
              'grid w-full gap-1 rounded-md border p-1 text-left',
              picked === i && 'border-primary ring-primary ring-2',
            )}
            onClick={() => onPick(i)}
          >
            <img src={c.src} alt={c.title} className="bg-muted aspect-square w-full rounded object-contain" />
            <span className={cn('text-xs font-medium', c.check.verdict !== 'ok' && 'text-destructive')}>
              {scoreText(c.check)}
              {picked === i && ' · выбрано'}
            </span>
            {c.check.note && (
              <span className="text-muted-foreground line-clamp-2 text-[11px] leading-tight">{c.check.note}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  )
}

/** «До» и «После» рядом. Сохранится та, которую выбрали. Адреса — data:, чтобы не следить за временными blob-адресами. */
export function BeforeAfter({
  beforeUrl,
  afterUrl,
  afterCheck,
  use,
  onUse,
}: {
  beforeUrl: string
  afterUrl: string
  /** Что сказала модель, сравнив результат с оригиналом. */
  afterCheck?: ImageCheck
  /** Что сохранится. */
  use: 'before' | 'after'
  onUse: (use: 'before' | 'after') => void
}) {
  const sides = [
    { side: 'before' as const, label: 'До: оригинал', url: beforeUrl, check: undefined },
    { side: 'after' as const, label: 'После: улучшено ИИ', url: afterUrl, check: afterCheck },
  ]
  return (
    <div className="grid gap-1.5">
      <p className="text-muted-foreground text-xs">Фон и свет улучшила модель. Сохранится та картинка, которую выберете.</p>
      <div className="grid grid-cols-2 gap-2">
        {sides.map((s) => (
          <button
            key={s.side}
            type="button"
            aria-pressed={use === s.side}
            className={cn(
              'grid gap-1 rounded-md border p-1 text-left',
              use === s.side && 'border-primary ring-primary ring-2',
            )}
            onClick={() => onUse(s.side)}
          >
            <img src={s.url} alt={s.label} className="bg-muted aspect-square w-full rounded object-contain" />
            <span className="text-xs font-medium">
              {s.label}
              {use === s.side && ' · сохранится'}
            </span>
            {s.check && (
              <span
                className={cn(
                  'line-clamp-2 text-[11px] leading-tight',
                  s.check.verdict === 'weak' ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                {s.check.verdict === 'skipped'
                  ? 'ИИ не смог сравнить с оригиналом'
                  : `${scoreText(s.check)}${s.check.note ? `: ${s.check.note}` : ''}`}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  )
}
