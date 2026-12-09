// Символ валюты (тенге). Для другой валюты поменяйте символ здесь.
const CURRENCY_SYMBOL = '₸'

const numFmt = new Intl.NumberFormat('ru-RU')
const dateTimeFmt = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

export const money = (n: number) => `${numFmt.format(Math.round(n))} ${CURRENCY_SYMBOL}`
export const num = (n: number) => numFmt.format(n)
export const dateTime = (iso: string) => dateTimeFmt.format(new Date(iso))

const dateFmt = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
/** Форматирует дату вида YYYY-MM-DD как дд.мм.гггг (без сдвига часовых поясов). */
export const dateOnly = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number)
  return dateFmt.format(new Date(y!, m! - 1, d!))
}
