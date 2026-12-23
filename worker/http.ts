// Ответы API: всегда JSON и без кеширования.
export function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function errorResponse(status: number, message: string): Response {
  return jsonResponse({ error: message }, status)
}
