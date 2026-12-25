import { RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Assistant } from '@/components/dashboard/assistant'
import { CategoryChart, MovementsChart } from '@/components/dashboard/charts'
import { KpiCards } from '@/components/dashboard/kpi-cards'
import { MovementDialog } from '@/components/dashboard/movement-dialog'
import { AddProductDialog, EditProductDialog } from '@/components/dashboard/product-dialog'
import { ProductsTable } from '@/components/dashboard/products-table'
import { ExpiryCard, LowStockCard, RecentMovements } from '@/components/dashboard/side-cards'
import { ThemeToggle } from '@/components/dashboard/theme-toggle'
import { Panel } from '@/components/dashboard/panel'
import { Footer } from '@/components/layout/footer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProductRow } from '@/components/ProductRow'
import { Button } from '@/components/ui/button'
import { useWarehouse } from '@/hooks/use-warehouse'
import { num } from '@/lib/format'
import { computeStats } from '@/lib/warehouse'
import type { MovementType, Product } from '../shared/types'

export default function App() {
  const {
    data,
    error,
    syncError,
    applyMovement,
    addProduct,
    updateProduct,
    removeProduct,
    reset,
    retry,
  } = useWarehouse()
  const [editing, setEditing] = useState<Product | null>(null)
  const [move, setMove] = useState<{ product: Product; type: MovementType } | null>(null)

  // Сумма остатков всех товаров, в штуках. Пока данные не загружены, это undefined.
  const totalUnits = data?.products.reduce((sum, p) => sum + p.stock, 0)

  // Заголовок вкладки браузера показывает общее количество товаров на складе.
  useEffect(() => {
    if (totalUnits === undefined) return // данные ещё не загрузились
    document.title = `Всего товаров: ${num(totalUnits)}`
  }, [totalUnits])

  if (!data) {
    return (
      <main className="flex min-h-svh flex-col items-center justify-center gap-3 p-6">
        {error ? (
          <>
            <p className="text-destructive text-sm">Не удалось загрузить данные: {error}</p>
            <Button variant="outline" onClick={retry}>
              Повторить
            </Button>
          </>
        ) : (
          <p className="text-muted-foreground text-sm">Загрузка склада…</p>
        )}
      </main>
    )
  }

  const stats = computeStats(data.products)

  // Кнопки ProductRow меняют тот же остаток, что видят таблица и карточки.
  function changeStock(product: Product, delta: number) {
    applyMovement(product.id, delta > 0 ? 'in' : 'out', Math.abs(delta), '')
    console.log(product.name, product.stock + delta)
  }

  // Диалогу нужен актуальный товар, а не копия на момент открытия.
  const moveProduct = data.products.find((p) => p.id === move?.product.id) ?? null

  return (
    <div className="mx-auto flex min-h-svh max-w-7xl 2xl:max-w-[96rem] flex-col gap-6 p-4 sm:p-6">
      <Header title="Склад магазина" subtitle="Остатки, приход и расход товаров">
        <Button
          variant="outline"
          onClick={() => {
            if (confirm('Очистить журнал в этом браузере? Общие остатки и товары не изменятся.'))
              void reset()
          }}
        >
          <RotateCcw className="size-4" />
          Сбросить демо
        </Button>
        <AddProductDialog onAdd={addProduct} />
        <ThemeToggle />
      </Header>

      <Main>
        {syncError && (
          <p role="alert" className="text-destructive text-sm">
            Общие остатки: {syncError}
          </p>
        )}

        <KpiCards stats={stats} />

        <Assistant />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <MovementsChart movements={data.movements} />
          <CategoryChart products={data.products} />
        </div>

        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <ProductsTable
              products={data.products}
              onMove={(product, type) => setMove({ product, type })}
              onEdit={setEditing}
              onRemove={(p) => {
                if (confirm(`Удалить «${p.name}»? Товар пропадёт на всех устройствах.`)) {
                  void removeProduct(p.id)
                }
              }}
            />
          </div>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-1">
            <ExpiryCard
              products={data.products}
              onWriteOff={(p) => {
                if (confirm(`Списать ${p.stock} ${p.unit} «${p.name}» (срок годности истёк)?`)) {
                  applyMovement(p.id, 'out', p.stock, 'Списание: истёк срок годности')
                }
              }}
            />
            <LowStockCard
              products={data.products}
              onRestock={(product) => setMove({ product, type: 'in' })}
            />
            <RecentMovements movements={data.movements} />
          </div>
        </div>

        <Panel title="Все товары (ProductRow)" description="Остаток общий для всех устройств">
          {data.products.map((product) => (
            <ProductRow
              key={product.id}
              product={product}
              stock={product.stock}
              changeStock={(delta) => changeStock(product, delta)}
            />
          ))}
        </Panel>
      </Main>

      <Footer />

      <EditProductDialog
        product={editing}
        onSave={updateProduct}
        onClose={() => setEditing(null)}
      />

      <MovementDialog
        key={move ? `${move.product.id}-${move.type}` : 'closed'}
        product={moveProduct}
        type={move?.type ?? 'in'}
        onClose={() => setMove(null)}
        onSubmit={(product, type, qty, note) => applyMovement(product.id, type, qty, note)}
      />
    </div>
  )
}
