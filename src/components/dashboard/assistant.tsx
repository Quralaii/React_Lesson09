import { Loader2, Sparkles } from 'lucide-react'
import { type FormEvent, type ReactNode, useState } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { AssistantReply } from '../../../shared/types'
import { Panel } from './panel'

const MAX_QUESTION = 500

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Названия найденных товаров в тексте ответа становятся ссылками на их страницы. */
function withLinks(answer: string, products: AssistantReply['products']): ReactNode[] {
  if (products.length === 0) return [answer]
  const idByName = new Map(products.map((p) => [p.name.toLowerCase(), p.id]))
  // Длинные названия первыми: «Масло сливочное» не должно перебить «Масло сливочное 180 г».
  const names = products.map((p) => escapeRegExp(p.name)).sort((a, b) => b.length - a.length)
  return answer.split(new RegExp(`(${names.join('|')})`, 'i')).map((part, i) => {
    const id = idByName.get(part.toLowerCase())
    return id ? (
      <Link key={i} to={`/product/${id}`} className="font-medium underline underline-offset-4">
        {part}
      </Link>
    ) : (
      part
    )
  })
}

const show = (args: unknown) => (typeof args === 'string' ? args : JSON.stringify(args))

export function Assistant() {
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [reply, setReply] = useState<AssistantReply | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const text = question.trim()
    if (!text || busy) return
    setBusy(true)
    setError(null)
    setReply(null)
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text }),
      })
      const body = (await res.json().catch(() => null)) as
        | (AssistantReply & { error?: string })
        | null
      if (!res.ok || !body || body.error) throw new Error(body?.error ?? `HTTP ${res.status}`)
      setReply(body)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Нет связи с сервером')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title="Спросите склад"
      description="Ответ пишет ИИ, а названия, цены и остатки он берёт из базы. Не больше 100 вопросов в сутки на весь сайт."
    >
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Спросите склад"
          placeholder="Например: что дешевле 700 ₸ и осталось меньше 20 штук?"
          maxLength={MAX_QUESTION}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <Button type="submit" disabled={busy || question.trim() === ''}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
          Спросить
        </Button>
      </form>

      <div aria-live="polite" className="mt-3 flex flex-col gap-3 text-sm">
        {busy && <p className="text-muted-foreground">Ищу на складе…</p>}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        {reply && (
          <>
            <p className="whitespace-pre-line">{withLinks(reply.answer, reply.products)}</p>
            <div className="text-muted-foreground border-t pt-2 text-xs">
              <p className="mb-1 font-medium">Журнал</p>
              {reply.log.length === 0 ? (
                <p>Функции не вызывались</p>
              ) : (
                <ul className="flex flex-col gap-0.5 font-mono">
                  {reply.log.map((call, i) => (
                    <li key={i} className="break-words">
                      {call.function}({show(call.arguments)}) →{' '}
                      {call.error ? `ошибка: ${call.error}` : `найдено товаров: ${call.found}`}
                    </li>
                  ))}
                </ul>
              )}
              {reply.skipped > 0 && (
                <p className="mt-1">
                  Ещё {reply.skipped} вызов(ов) отклонено: не больше 3 на вопрос
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </Panel>
  )
}
