// Durable Object: держит WebSocket-соединения всех устройств и рассылает им изменения.
import { DurableObject } from 'cloudflare:workers'

import type { ServerMessage } from '../shared/types'
import type { Env } from './env'
import { readStock } from './stock'

export class StockHub extends DurableObject<Env> {
  // Рассылки идут строго по очереди: более старый снимок не обгонит новый.
  private queue: Promise<void> = Promise.resolve()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    // На «ping» отвечаем «pong», не будя объект.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  // Подключение нового устройства.
  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    // acceptWebSocket позволяет объекту «засыпать», не разрывая соединения.
    this.ctx.acceptWebSocket(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  // Клиенты только слушают: всё, что они присылают, игнорируем.
  webSocketMessage() {}

  // Вызывается из Worker после записи в базу.
  notify(type: ServerMessage['type']): Promise<void> {
    this.queue = this.queue.then(() => this.broadcast(type)).catch((e) => console.error(e))
    return this.queue
  }

  private async broadcast(type: ServerMessage['type']) {
    const sockets = this.ctx.getWebSockets()
    if (sockets.length === 0) return

    const message: ServerMessage =
      type === 'stock' ? { type, stock: await readStock(this.env.DB) } : { type }
    const text = JSON.stringify(message)

    for (const socket of sockets) {
      try {
        socket.send(text)
      } catch {
        // Соединение уже закрывается: устройство переподключится само.
      }
    }
  }
}
