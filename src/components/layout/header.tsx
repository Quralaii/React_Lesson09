import { Warehouse } from 'lucide-react'
import type { ReactNode } from 'react'

interface HeaderProps {
  title: string
  subtitle?: string
  /** Кнопки и другие действия справа: передаются как `children`. */
  children?: ReactNode
}

/** Шапка страницы: логотип и заголовок слева, действия (children) справа. */
export function Header({ title, subtitle, children }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-lg">
          <Warehouse className="size-5" />
        </span>
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="text-muted-foreground text-sm">{subtitle}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  )
}
