import { useWarehouse } from '@/hooks/use-warehouse'

/**
 * Товар по id для страницы товара.
 * Данные те же, что у склада: остаток общий и меняется без обновления страницы.
 */
export function useProduct(id: string | undefined) {
  const { data, error, retry } = useWarehouse()

  return {
    /** Нет, пока данные не пришли, а также если такого товара нет (или его удалили). */
    product: data?.products.find((p) => p.id === id),
    /** true, пока список товаров не загружен. Если загрузка не удалась, он остаётся true и заполнен error. */
    loading: !data,
    error,
    /** Повторить загрузку после ошибки. */
    retry,
  }
}
