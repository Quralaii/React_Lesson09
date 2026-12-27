import { SearchX } from 'lucide-react'

import { PageShell } from '@/components/layout/page-shell'
import { Card, CardContent } from '@/components/ui/card'

/** Страница 404. Заголовок можно сменить: у товара он «Товар не найден». */
export function NotFoundPage({ title = 'Страница не найдена' }: { title?: string }) {
  return (
    <PageShell>
      <Card className="mx-auto w-full max-w-md py-10 text-center">
        <CardContent className="flex flex-col items-center gap-3">
          <span className="bg-muted text-muted-foreground flex size-16 items-center justify-center rounded-2xl">
            <SearchX className="size-8" />
          </span>
          <p className="text-4xl font-bold tracking-tight">404</p>
          <h2 className="text-muted-foreground text-base">{title}</h2>
        </CardContent>
      </Card>
    </PageShell>
  )
}
