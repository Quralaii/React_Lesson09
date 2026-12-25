import { Package } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router'

import { PageShell } from '@/components/layout/page-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { NotFoundPage } from '@/pages/NotFoundPage'
import type { Product } from '../../shared/types'

type Status = 'found' | 'missing' | 'error'

export function ProductPage() {
  const { id } = useParams()
  // Ответ сервера вместе с id, для которого он получен: после смены адреса старый не годится.
  const [result, setResult] = useState<{ id: string; status: Status } | null>(null)
  const [attempt, setAttempt] = useState(0)

  // Спрашиваем сервер, есть ли такой товар. Удалённых в списке нет.
  useEffect(() => {
    if (!id) return
    let cancelled = false
    async function check(id: string) {
      let status: Status
      try {
        const res = await fetch('/api/products')
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const products = (await res.json()) as Product[]
        status = products.some((p) => p.id === id) ? 'found' : 'missing'
      } catch {
        status = 'error'
      }
      if (!cancelled) setResult({ id, status })
    }
    void check(id)
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  const status = result && result.id === id ? result.status : 'loading'

  if (status === 'missing') return <NotFoundPage />

  return (
    <PageShell>
      <Card className="mx-auto w-full max-w-md py-10 text-center">
        <CardContent className="flex flex-col items-center gap-3">
          {status === 'loading' && <p className="text-muted-foreground text-sm">Загрузка…</p>}

          {status === 'error' && (
            <>
              <p className="text-destructive text-sm">Не удалось загрузить товар</p>
              <Button
                variant="outline"
                onClick={() => {
                  setResult(null)
                  setAttempt((n) => n + 1)
                }}
              >
                Повторить
              </Button>
            </>
          )}

          {status === 'found' && (
            <>
              <span className="bg-muted text-muted-foreground flex size-16 items-center justify-center rounded-2xl">
                <Package className="size-8" />
              </span>
              <p className="text-muted-foreground text-sm">ID товара</p>
              <h2 className="text-4xl font-bold tracking-tight break-all">{id}</h2>
            </>
          )}
        </CardContent>
      </Card>
    </PageShell>
  )
}
