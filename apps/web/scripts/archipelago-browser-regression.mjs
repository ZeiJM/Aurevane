import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { bakeFerryFleet } from './world-sprites/build-ferry-fleet.mjs'

const require = createRequire(import.meta.url)
const { createServer } = await import(
  pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] }))
)
const { chromium } = require('@playwright/test')
const web = resolve(import.meta.dirname, '..')
const evidence =
  process.env.AV_ARCHIPELAGO_EVIDENCE_DIR || resolve(tmpdir(), 'isola-archipelago-browser')
await mkdir(evidence, { recursive: true })
await bakeFerryFleet()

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
          .globe canvas{width:min(91vw,670px);height:auto;aspect-ratio:1}
          .local-map{position:relative;overflow:hidden}
          .ground,.ground>div{position:absolute;inset:0;pointer-events:none}
          .local-map canvas{position:relative}
          .ground canvas{position:absolute}</style>
          <body><div class="local-map"><canvas></canvas></div><script type="module">
          const query = new URLSearchParams(location.search);
          if(['globe','uncharted'].includes(query.get('scene')))document.body.classList.add('globe');
          if(query.get('renderer')==='sector'){
            const ground=document.createElement('div');
            ground.className='ground';
            ground.innerHTML='<div data-fixture-ground hidden></div>';
            const local = document.querySelector('.local-map');
            local.prepend(ground);
            local.querySelector('canvas').dataset.characterName='Pathfinder';
            local.querySelector('canvas').dataset.portrait='/api/media/appearance/7/human-m-0001.v1/neutral.svg';
          }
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
      coast: 'regional-ground-v07.webp',
    })) {
      const page = await browser.newPage(
        scene === 'coast' ? { ...options, reducedMotion: 'reduce' } : options,
      )
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      if (scene === 'coast') {
        // Reveal the offshore join under the tree canopies.
        await page.route(
          /(?:living-trees-v03|painterly-landmarks|rounded-outcrops|regional-outcrops|painterly-wildlife)[^/]*\.webp$/,
          (route) => route.abort(),
        )
      }
      const loaded = page.waitForResponse(
        (response) => response.url().endsWith(`/${asset}`) && response.ok(),
      )
      const ocean =
        scene === 'coast'
          ? page.waitForResponse(
              (response) => response.url().endsWith('/ocean-swell-v02.webp') && response.ok(),
            )
          : null
      const vessel = ['harbor', 'bridge', 'moontide'].includes(scene)
        ? page.waitForResponse(
            (response) =>
              /ferry-travel-hull-[a-z-]+-v01\.webp$/.test(response.url()) && response.ok(),
          )
        : null
      await page.goto(`http://127.0.0.1:${port}/isola-fixture?scene=${scene}`)
      await page.waitForSelector('body[data-ready="true"]')
      await loaded
      await vessel
      await ocean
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
      if (scene === 'coast') {
        const hardEdge = await page.locator('canvas').evaluate(async (canvas) => {
          for (let frame = 0; frame < 5; frame++)
            await new Promise((done) => requestAnimationFrame(done))
          const { width, height } = canvas
          const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data
          let largest = 0
          // The northern sector border is just above the centered avatar.
          // Count adjacent pixels that jump from blue ocean to warm ground.
          for (let y = Math.floor(height / 2 - 56); y < height / 2 - 15; y++) {
            let edges = 0
            let samples = 0
            for (let x = 5; x < width - 5; x++) {
              if (Math.abs(x - width / 2) < 40) continue
              const above = (y * width + x) * 4
              const below = above + width * 4
              const delta = pixels[below] - pixels[below + 2] - pixels[above] + pixels[above + 2]
              if (delta > 64) edges++
              samples++
            }
            largest = Math.max(largest, edges / samples)
          }
          return largest
        })
        assert.ok(hardEdge < 0.36, `${frame} coast has a hard line across ${hardEdge} of a row`)
      }
      await page.screenshot({ path: resolve(evidence, `${frame}-${scene}.png`) })
      assert.deepEqual(errors, [], `${frame} ${scene}`)
      console.log(`${frame} ${scene}: rendered and loaded ${asset}`)
      await page.close()
    }

    const page = await browser.newPage({ ...options, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`http://127.0.0.1:${port}/isola-fixture?scene=coast&renderer=sector`)
    const stage = page.locator('.local-map > canvas')
    const ground = page.locator('[data-fixture-ground]')
    await page.waitForFunction(() => {
      const stage = document.querySelector('.local-map > canvas')
      return (
        stage?.dataset.worldMapScene === 'new-engine-travel' &&
        stage.dataset.worldTerrainRenderer === 'new-engine-sector-map' &&
        stage.dataset.worldSectorArt === 'ready' &&
        Number(stage.dataset.embodiedActors) > 0
      )
    })
    await page.waitForLoadState('networkidle')
    assert.ok(await ground.locator('canvas').count())
    const chunk = await ground.locator('canvas:visible').last().elementHandle()
    assert.ok(chunk)
    const originalWidth = await chunk.evaluate((element) => element.style.width)
    await stage.hover()
    await page.mouse.wheel(0, -150)
    await page.waitForFunction(
      ([element, width]) => element.isConnected && element.style.width !== width,
      [chunk, originalWidth],
    )
    const bounds = await stage.boundingBox()
    assert.ok(bounds)
    const { row, groundStep } = await stage.evaluate((element) => ({
      row: Number(element.dataset.travellerY),
      groundStep: Number(element.dataset.tileSize) * Number(element.dataset.mapScaleY),
    }))
    await stage.click({ position: { x: bounds.width / 2, y: bounds.height / 2 + groundStep } })
    await page.waitForFunction(
      (landing) =>
        Math.abs(
          Number(document.querySelector('.local-map > canvas').dataset.travellerY) - landing,
        ) < 0.001,
      row + 1,
    )
    await page.waitForSelector('[data-destination]')
    await page.screenshot({ path: resolve(evidence, `${frame}-new-engine-coast.png`) })
    console.log(
      `${frame} new engine coast: retained terrain through zoom and resolved a travel click`,
    )

    const harborArt = page.waitForResponse(
      (response) => response.url().endsWith('/isola-ferry-terminal-v03.webp') && response.ok(),
    )
    const ferryArt = page.waitForResponse(
      (response) => /ferry-travel-hull-[a-z-]+-v01\.webp$/.test(response.url()) && response.ok(),
    )
    await page.goto(`http://127.0.0.1:${port}/isola-fixture?scene=harbor&renderer=sector`)
    await page.waitForFunction(() => {
      const stage = document.querySelector('.local-map > canvas')
      return (
        stage?.dataset.worldMapScene === 'new-engine-travel' &&
        stage.dataset.worldTerrainRenderer === 'new-engine-sector-map' &&
        stage.dataset.worldSectorArt === 'ready' &&
        Number(stage.dataset.embodiedActors) > 0
      )
    })
    await Promise.all([harborArt, ferryArt])
    await page.waitForLoadState('networkidle')
    assert.ok(await ground.locator('canvas:visible').count())
    assert.deepEqual(errors, [], `${frame} new engine coast and harbor`)
    await page.screenshot({ path: resolve(evidence, `${frame}-new-engine-harbor.png`) })
    await page.close()
    console.log(`${frame} new engine harbor: retained terrain and painted the terminal and ferry`)
  }
} finally {
  await browser.close()
  await server.close()
}
