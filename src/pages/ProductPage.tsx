import { ArrowRight } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useParams } from 'react-router'

import { ExpiryCell } from '@/components/dashboard/products-table'
import { PageShell } from '@/components/layout/page-shell'
import { ImageSource } from '@/components/ImageSource'
import { ProductImage } from '@/components/ProductImage'
import { StatusBadge } from '@/components/StatusBadge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useImageCredit } from '@/hooks/use-image-credit'
import { useProduct } from '@/hooks/useProduct'
import { money, num } from '@/lib/format'
import { NotFoundPage } from '@/pages/NotFoundPage'

export function ProductPage() {
  const { id } = useParams()
  const { product, next, loading, error, retry } = useProduct(id)
  const credit = useImageCredit(product)

  // Название товара в заголовке вкладки. Следим за name, а не за id: при первом показе
  // страницы товар ещё не загружен, и эффект с [id] не дождался бы его.
  // Уходя со страницы, возвращаем прежний заголовок, иначе название останется на вкладке списка.
  const name = product?.name
  useEffect(() => {
    if (!name) return // товар ещё не загружен
    const previous = document.title
    document.title = name
    return () => {
      document.title = previous
    }
  }, [name])

  // Данные загружены, а такого товара нет (или его удалили).
  if (!loading && !product) return <NotFoundPage />

  return (
    <PageShell
      actions={
        next && (
          <Link to={`/product/${next.id}`} className={buttonVariants({ variant: 'outline' })}>
            Следующий товар
            <ArrowRight className="size-4" />
          </Link>
        )
      }
    >
      <Card className="mx-auto w-full max-w-3xl">
        <CardContent>
          {!product ? (
            <div className="flex flex-col items-center gap-3 py-10">
              {error ? (
                <>
                  <p className="text-destructive text-sm">Не удалось загрузить товар: {error}</p>
                  <Button variant="outline" onClick={retry}>
                    Повторить
                  </Button>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">Загрузка…</p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <ProductImage product={product} size="aspect-square w-full" iconSize="size-16" />
                {credit && <ImageSource credit={credit} />}
              </div>

              <div className="flex flex-col gap-4">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight">{product.name}</h2>
                  <p className="text-muted-foreground">
                    {product.sku} · {product.category}
                  </p>
                  <p className="text-muted-foreground text-xs break-all">ID: {product.id}</p>
                </div>
                {product.description && <p>{product.description}</p>}

                <div>
                  <p className="text-muted-foreground">Осталось на складе</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-4xl font-bold tracking-tight tabular-nums">
                      {num(product.stock)} {product.unit}
                    </span>
                    <StatusBadge product={product} />
                  </div>
                  <p className="text-muted-foreground">
                    Минимум: {num(product.minStock)} {product.unit}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 border-t pt-4">
                  <div>
                    <dt className="text-muted-foreground">Цена</dt>
                    <dd className="text-lg font-medium">{money(product.price)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Срок годности</dt>
                    <dd>
                      <ExpiryCell product={product} />
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </PageShell>
  )
}
