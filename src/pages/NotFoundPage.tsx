import { SearchX } from 'lucide-react'

import { PageShell } from '@/components/layout/page-shell'
import { Card, CardContent } from '@/components/ui/card'

/** Страница 404: и для неизвестного товара, и для любого другого адреса. */
export function NotFoundPage() {
  return (
    <PageShell>
      <Card className="mx-auto w-full max-w-md py-10 text-center">
        <CardContent className="flex flex-col items-center gap-3">
          <span className="bg-muted text-muted-foreground flex size-16 items-center justify-center rounded-2xl">
            <SearchX className="size-8" />
          </span>
          <p className="text-4xl font-bold tracking-tight">404</p>
          <h2 className="text-muted-foreground text-base">Товар не найден</h2>
        </CardContent>
      </Card>
    </PageShell>
  )
}
