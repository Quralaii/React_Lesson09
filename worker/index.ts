export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/')) {
      return Response.json({
        message: 'Hello from Cloudflare Worker!',
        path: url.pathname,
        time: new Date().toISOString(),
      })
    }

    // Everything else is served from static assets (SPA fallback).
    return new Response(null, { status: 404 })
  },
} satisfies ExportedHandler
