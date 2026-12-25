import { Link, useParams } from 'react-router'

export function ProductPage() {
  const { id } = useParams()

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6">
      <h1 className="text-center text-4xl font-bold break-all">{id}</h1>
      <Link to="/" className="text-muted-foreground text-sm hover:underline">
        ← Все товары
      </Link>
    </main>
  )
}
