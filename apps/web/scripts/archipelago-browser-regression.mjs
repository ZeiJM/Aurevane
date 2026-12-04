import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const { createServer } = await import(
  pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] }))
)
const { chromium } = require('@playwright/test')
const web = resolve(import.meta.dirname, '..')
const evidence =
  process.env.AV_ARCHIPELAGO_EVIDENCE_DIR || resolve(tmpdir(), 'isola-archipelago-browser')
await mkdir(evidence, { recursive: true })

const server = await createServer({
  root: web,
  configFile: false,
  resolve: { alias: { '@': resolve(web, 'src') } },
  server: { host: '127.0.0.1', port: 0, hmr: false },
  plugins: [
    {
      name: 'isola-browser-fixture',
      configureServer({ middlewares }) {
        middlewares.use('/isola-fixture', (_request, response) => {
          response.setHeader('Content-Type', 'text/html; charset=utf-8')
          response.end(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1">
          <style>body{margin:0;background:#0d2438;display:grid;place-items:center;min-height:100svh}
          canvas{display:block;width:min(100vw,1120px);height:min(100svh,675px)}
          .globe canvas{width:min(91vw,670px);height:auto;aspect-ratio:1}</style>
          <body><canvas></canvas><script type="module">
          if(['globe','uncharted'].includes(new URLSearchParams(location.search).get('scene')))document.body.classList.add('globe');
          await import('/e2e/fixtures/isola-archipelago-harness.ts');</script></body></html>`)
        })
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({
  ...(process.env.AV_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.AV_CHROMIUM_EXECUTABLE }
    : {}),
  args: ['--disable-gpu', '--disable-dev-shm-usage', '--no-sandbox'],
})
try {
  const { port } = server.httpServer.address()
  for (const [frame, options] of Object.entries({
    desktop: { viewport: { width: 1440, height: 900 } },
    phone: { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true },
  })) {
    for (const [scene, asset] of Object.entries({
      globe: 'isola-globe-v04.webp',
      uncharted: 'isola-globe-v04.webp',
      harbor: 'isola-ferry-terminal-v03.webp',
      bridge: 'wisteria-span-v01.webp',
      moontide: 'moontide-crossing-v01.webp',
      river: 'inland-liquids-v03.webp',
      lava: 'inland-liquids-v03.webp',
    })) {
      const page = await browser.newPage(options)
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      const loaded = page.waitForResponse(
        (response) => response.url().endsWith(`/${asset}`) && response.ok(),
      )
      const vessel = ['harbor', 'bridge', 'moontide'].includes(scene)
        ? page.waitForResponse(
            (response) => /ferry-travel-hull-v0[567]\.webp$/.test(response.url()) && response.ok(),
          )
        : null
      await page.goto(`http://127.0.0.1:${port}/isola-fixture?scene=${scene}`)
      await page.waitForSelector('body[data-ready="true"]')
      await loaded
      await vessel
      await page.waitForLoadState('networkidle')
      await page.waitForFunction(() => {
        const canvas = document.querySelector('canvas')
        return canvas?.width >= 300 && canvas?.height >= 300
      })
      if (scene === 'harbor') {
        const motion = await page.locator('canvas').evaluate(async (canvas) => {
          const { width, height } = canvas
          const ctx = canvas.getContext('2d')
          const sample = () => ctx.getImageData(0, 0, width, height).data
          const before = sample()
          const waterPixels = []
          for (let index = 0; index < before.length; index += 196) {
            if (before[index + 2] > before[index + 1] && before[index + 1] > before[index] + 10)
              waterPixels.push(index)
          }
          for (let frame = 0; frame < 10; frame++) {
            await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
            const after = sample()
            if (waterPixels.some((index) => Math.abs(before[index + 2] - after[index + 2]) > 1))
              return { animated: true, samples: waterPixels.length }
          }
          return { animated: false, samples: waterPixels.length }
        })
        assert.ok(
          motion.animated,
          `${frame} water did not animate across ${motion.samples} samples`,
        )
      }
      await page.screenshot({ path: resolve(evidence, `${frame}-${scene}.png`) })
      assert.deepEqual(errors, [], `${frame} ${scene}`)
      console.log(`${frame} ${scene}: rendered and loaded ${asset}`)
      await page.close()
    }
  }
} finally {
  await browser.close()
  await server.close()
}
