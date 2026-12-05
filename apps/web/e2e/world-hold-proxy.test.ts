import { createServer, type Server } from 'node:http'
import { setTimeout } from 'node:timers/promises'
import { expect, it } from 'vitest'
import {
  createWorldHoldProxy,
  WORLD_HOLD_PROXY_HEALTH,
  WORLD_WRITE_DELAY_HEADER,
  WORLD_WRITE_DELAY_MS,
} from './world-hold-proxy'

async function listen(server: Server) {
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected a loopback TCP port.')
  return address.port
}

it('adds the full hold after the World write body while forwarding ordinary traffic', async () => {
  let received: { host?: string; cookie?: string; body: string } | undefined
  let bodyCompleteAt = 0
  const upstream = createServer(async (incoming, outgoing) => {
    if (incoming.method === 'POST') {
      const chunks: Buffer[] = []
      for await (const chunk of incoming) chunks.push(chunk)
      received = {
        host: incoming.headers.host,
        cookie: incoming.headers.cookie,
        body: Buffer.concat(chunks).toString(),
      }
      outgoing.writeHead(409, { 'content-type': 'application/json' })
      outgoing.write('{"status":')
      await setTimeout(30)
      bodyCompleteAt = performance.now()
      outgoing.end('"conflict"}')
      return
    }
    outgoing.writeHead(200, { [WORLD_WRITE_DELAY_HEADER]: String(WORLD_WRITE_DELAY_MS) })
    outgoing.end('terrain')
  })
  const proxy = createWorldHoldProxy(await listen(upstream))
  try {
    const port = await listen(proxy)
    const origin = `http://127.0.0.1:${port}`
    const health = await fetch(origin + WORLD_HOLD_PROXY_HEALTH)
    expect(health.status).toBe(204)

    const scene = await fetch(origin + '/api/world')
    expect(await scene.text()).toBe('terrain')
    expect(scene.headers.has(WORLD_WRITE_DELAY_HEADER)).toBe(false)

    const write = await fetch(origin + '/api/world', {
      method: 'POST',
      headers: { cookie: 'fixture=session' },
      body: '{"intent":"walk"}',
    })
    expect(write.status).toBe(409)
    expect(write.headers.get(WORLD_WRITE_DELAY_HEADER)).toBe(String(WORLD_WRITE_DELAY_MS))
    expect(await write.text()).toBe('{"status":"conflict"}')
    expect(performance.now() - bodyCompleteAt).toBeGreaterThanOrEqual(WORLD_WRITE_DELAY_MS - 2)
    expect(received).toEqual({
      host: `127.0.0.1:${port}`,
      cookie: 'fixture=session',
      body: '{"intent":"walk"}',
    })
  } finally {
    proxy.close()
    upstream.close()
  }
})
