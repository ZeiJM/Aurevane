import { createServer, request } from 'node:http'
import { pipeline } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { setTimeout as delay } from 'node:timers/promises'

export const WORLD_WRITE_DELAY_HEADER = 'x-aurevane-test-world-write-delay-ms'
export const WORLD_WRITE_DELAY_MS = 90
export const WORLD_HOLD_PROXY_HEALTH = '/__aurevane_world_timing_ready__'

export function createWorldHoldProxy(upstreamPort: number) {
  return createServer((incoming, outgoing) => {
    if (incoming.method === 'GET' && incoming.url === WORLD_HOLD_PROXY_HEALTH) {
      outgoing.writeHead(204).end()
      return
    }

    const fail = () => {
      if (outgoing.destroyed || outgoing.writableEnded) return
      if (outgoing.headersSent) outgoing.destroy()
      else outgoing.writeHead(502).end('Local World timing upstream unavailable.')
    }
    const hold = incoming.method === 'POST' && incoming.url?.split('?')[0] === '/api/world'
    const upstream = request(
      {
        hostname: '127.0.0.1',
        port: upstreamPort,
        path: incoming.url,
        method: incoming.method,
        headers: incoming.headers,
      },
      (reply) => {
        const headers = { ...reply.headers }
        delete headers[WORLD_WRITE_DELAY_HEADER]
        if (!hold) {
          outgoing.writeHead(reply.statusCode ?? 502, headers)
          pipeline(reply, outgoing, () => {})
          return
        }

        // Forward exactly the bytes received from Next after the injected
        // reply delay. The browser uses its normal network and cache paths.
        void (async () => {
          const bytes = await buffer(reply)
          await delay(WORLD_WRITE_DELAY_MS, undefined, { ref: false })
          if (outgoing.destroyed) return
          headers[WORLD_WRITE_DELAY_HEADER] = String(WORLD_WRITE_DELAY_MS)
          outgoing.writeHead(reply.statusCode ?? 502, headers).end(bytes)
        })().catch(fail)
      },
    )
    upstream.once('error', fail)
    incoming.once('error', () => upstream.destroy())
    outgoing.once('close', () => {
      if (!outgoing.writableEnded) upstream.destroy()
    })
    incoming.pipe(upstream)
  })
}

if (process.argv[2] === '--serve-world-hold-proxy') {
  createWorldHoldProxy(3101).listen(3100, '127.0.0.1')
}
