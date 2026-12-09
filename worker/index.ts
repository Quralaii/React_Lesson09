import { buildSeed } from './seed'

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    // Начальные данные склада. Дальше клиент хранит состояние в localStorage.
    if (url.pathname === '/api/inventory') {
      return Response.json(buildSeed(), {
        headers: { 'Cache-Control': 'no-store' },
      })
    }

    if (url.pathname === '/api/health') {
      return Response.json({ ok: true })
    }

    return Response.json({ error: 'Not found' }, { status: 404 })
  },
} satisfies ExportedHandler
