import { cn } from '@/lib/utils'
import { commonsUrl, type ImageCredit } from '../../shared/types'

/** Подпись к фото из интернета: автор, лицензия и ссылка на страницу файла. */
export function ImageSource({ credit, className }: { credit: ImageCredit; className?: string }) {
  return (
    <p className={cn('text-muted-foreground text-xs', className)}>
      Фото: {credit.author ?? 'автор не указан'}
      {credit.license && ` · ${credit.license}`} ·{' '}
      <a
        href={commonsUrl(credit.file)}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-2"
      >
        Wikimedia Commons
      </a>
      {credit.edited && ' · обработано ИИ: фон и свет'}
    </p>
  )
}
