import type { ReactNode } from 'react'

/** Основное содержимое страницы между шапкой и подвалом (`children`). */
export function Main({ children }: { children: ReactNode }) {
  return <main className="flex flex-col gap-6">{children}</main>
}
