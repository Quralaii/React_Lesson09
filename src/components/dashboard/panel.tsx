import type { ReactNode } from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

interface PanelProps {
  title: string
  description?: ReactNode
  /** Необязательный блок под заголовком (например, поиск и фильтры). */
  toolbar?: ReactNode
  /** Содержимое панели: компонент сам решает, где его показать. */
  children: ReactNode
}

/** Карточка с заголовком; тело карточки передаётся как `children`. */
export function Panel({ title, description, toolbar, children }: PanelProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {toolbar}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
