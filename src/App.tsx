import { useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

type ApiResponse = { message: string; path: string; time: string }

export default function App() {
  const [data, setData] = useState<ApiResponse | null>(null)
  const [loading, setLoading] = useState(false)

  async function callWorker() {
    setLoading(true)
    try {
      const res = await fetch('/api/hello')
      setData(await res.json())
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>Vite + React + shadcn/ui</CardTitle>
            <Badge>Cloudflare</Badge>
          </div>
          <CardDescription>
            Demo: frontend and Worker API run on one Vite dev server via
            @cloudflare/vite-plugin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data ? (
            <pre className="bg-muted overflow-auto rounded-md p-3 text-xs">
              {JSON.stringify(data, null, 2)}
            </pre>
          ) : (
            <p className="text-muted-foreground text-sm">
              Click the button to call <code>/api/hello</code>.
            </p>
          )}
        </CardContent>
        <CardFooter>
          <Button onClick={callWorker} disabled={loading}>
            {loading ? 'Loading…' : 'Call Worker API'}
          </Button>
        </CardFooter>
      </Card>
    </main>
  )
}
