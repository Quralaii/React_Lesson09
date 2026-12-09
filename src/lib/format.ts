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
