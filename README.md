# React Lesson — Vite + React + shadcn/ui + Cloudflare

Demo project: React 19 SPA (Vite 8, Tailwind 4, shadcn/ui) with a Cloudflare Worker API,
running together on one dev server via `@cloudflare/vite-plugin`.

## Scripts

- `npm run dev` — dev server (frontend + Worker in workerd)
- `npm run build` — type-check and production build into `.cloudflare/output`
- `npm run preview` — preview the build in the Workers runtime

## Structure

- `src/` — React app, `src/components/ui` — shadcn components
- `worker/index.ts` — Worker; handles `/api/*`
- `cloudflare.config.ts` — Worker and static assets config (replaces `wrangler.jsonc` in plugin v2)

Add more shadcn components: `npx shadcn@latest add <name>`.
