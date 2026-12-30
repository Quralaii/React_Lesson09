import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { ThemeToggle } from '@/components/dashboard/theme-toggle'
import { Footer } from '@/components/layout/footer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { buttonVariants } from '@/components/ui/button'

/** Каркас отдельной страницы: та же шапка и подвал, что у склада, и кнопка назад. `actions` — ссылки справа от неё. */
export function PageShell({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-svh max-w-7xl 2xl:max-w-[96rem] flex-col gap-6 p-4 sm:p-6">
      <Header title="Склад магазина" subtitle="Остатки, приход и расход товаров">
        <ThemeToggle />
      </Header>

      <Main>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/" className={buttonVariants({ variant: 'outline' })}>
            <ArrowLeft className="size-4" />
            Все товары
          </Link>
          {actions}
        </div>
        {children}
      </Main>

      <Footer />
    </div>
  )
}
