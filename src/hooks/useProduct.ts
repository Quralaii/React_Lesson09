import { useWarehouse } from '@/hooks/use-warehouse'

/**
 * Товар по id для страницы товара.
 * Данные те же, что у склада: остаток общий и меняется без обновления страницы.
 */
export function useProduct(id: string | undefined) {
  const { data, error, retry } = useWarehouse()
  const products = data?.products
  const index = products?.findIndex((p) => p.id === id) ?? -1

  return {
    /** Нет, пока данные не пришли, а также если такого товара нет (или его удалили). */
    product: index >= 0 ? products?.[index] : undefined,
    /** Следующий товар в списке склада; после последнего снова первый. Нет, если товар один или не найден. */
    next: products && index >= 0 && products.length > 1 ? products[(index + 1) % products.length] : undefined,
    /** true, пока список товаров не загружен. Если загрузка не удалась, он остаётся true и заполнен error. */
    loading: !data,
    error,
    /** Повторить загрузку после ошибки. */
    retry,
  }
}
