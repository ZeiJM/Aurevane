// Mount production battle controls and artwork; all server responses are local fixtures.
// Run: pnpm --filter @aurevane/web exec node scripts/battle-targeting-browser-regression.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openGroundEffectParameters } from '../e2e/ground-authoring-helpers.ts'

const require = createRequire(import.meta.url)
const { createServer } = await import(
  pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] }))
)
const { chromium } = require(
  require.resolve('playwright', { paths: [require.resolve('@playwright/test')] }),
)
const web = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = resolve(web, '../..')
const fixture = await fs.mkdtemp(resolve(tmpdir(), 'battle-targeting-'))
const output = process.env.AV_TARGETING_EVIDENCE_DIR || resolve(fixture, 'evidence')
await fs.mkdir(output, { recursive: true })
await fs.copyFile(
  resolve(web, 'e2e/fixtures/battle-ally-inspection-harness.jsx'),
  resolve(fixture, 'entry.jsx'),
)
await fs.copyFile(
  resolve(web, 'e2e/fixtures/percentage-dot-viewer-state.ts'),
  resolve(fixture, 'percentage-dot-viewer-state.ts'),
)
await fs.copyFile(
  resolve(web, 'e2e/fixtures/discipline-management-navigation.jsx'),
  resolve(fixture, 'next-mock.jsx'),
)
await fs.writeFile(
  resolve(fixture, 'index.html'),
  '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="/entry.jsx"></script></body></html>',
)
await fs.writeFile(
  resolve(fixture, 'production-styles.js'),
  [
    '@aurevane/ui/styles.css',
    ...[
      'globals',
      'pv1e-shell-fixes',
      'mobile-ui-batch',
      'portrait-ratio-standardization',
      'desktop-readability',
      'desktop-page-fit',
      'mobile-readability',
      'concept-shell',
      'profile-ui-readability-pass',
      'sitewide-layout-v2',
      'approved-adventure',
      'approved-mist',
    ].map((name) => `@/app/${name}.css`),
  ]
    .map((path) => `import '${path}'`)
    .join('\n'),
)
await fs.writeFile(
  resolve(fixture, 'next-dynamic.jsx'),
  `import React from 'react';export default function dynamic(loader){const Component=React.lazy(()=>loader().then(value=>({default:value})));return props=><React.Suspense fallback={null}><Component {...props}/></React.Suspense>}`,
)
const server = await createServer({
  configFile: false,
  root: fixture,
  publicDir: resolve(web, 'public'),
  resolve: {
    alias: {
      '@': resolve(web, 'src'),
      '@aurevane/game-core': resolve(root, 'packages/game-core/src'),
      '@aurevane/validation': resolve(root, 'packages/validation/src'),
      '@aurevane/audio': resolve(root, 'packages/audio/src/index.ts'),
      '@aurevane/ui/styles.css': resolve(root, 'packages/ui/src/styles.css'),
      'next/link': resolve(web, 'e2e/fixtures/next-link.jsx'),
      'next/dynamic': resolve(fixture, 'next-dynamic.jsx'),
      'next/image': resolve(fixture, 'next-mock.jsx'),
      'next/navigation': resolve(fixture, 'next-mock.jsx'),
      react: resolve(web, 'node_modules/react'),
      'react-dom': resolve(web, 'node_modules/react-dom'),
    },
  },
  esbuild: { jsx: 'automatic' },
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { allow: [root, fixture] } },
  optimizeDeps: { include: ['react', 'react-dom/client'] },
})
await server.listen()
const browser = await chromium.launch({
  ...(process.env.AV_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.AV_CHROMIUM_EXECUTABLE }
    : {}),
  args: ['--no-sandbox'],
  headless: true,
})
const errors = []
let cases = 0
const commits = (page) =>
  page.evaluate(() => window.calls.filter((call) => /\/(commit|intents)$/.test(call.path)))
const tile = (page, x, y) =>
  page
    .locator('#battlefield')
    .getByRole('button', { name: new RegExp(`^Tile ${x + 1}, ${y + 1};`) })
try {
  // Exercise the same terrain and sprite layer through all three consumers.
  const appearance = await server.ssrLoadModule(
    '@/app/api/media/appearance/[version]/[blueprint]/[asset]/route.ts',
  )
  for (const mode of ['pve', 'pvp', 'spectator']) {
    const page = await browser.newPage({ viewport: { width: 1447, height: 700 } })
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route('**/api/media/appearance/**', async (route) => {
      const [version, blueprint, asset] = new URL(route.request().url()).pathname
        .split('/')
        .slice(-3)
      const response = await appearance.GET(new Request(route.request().url()), {
        params: Promise.resolve({ version, blueprint, asset }),
      })
      await route.fulfill({
        status: response.status,
        contentType: 'image/svg+xml',
        body: await response.text(),
      })
    })
    const sceneryImage = page.waitForResponse((response) =>
      response.url().endsWith('/media/art/battle/frostmere-shelf-arena-v01.webp'),
    )
    await page.goto(
      server.resolvedUrls.local[0] +
        `?mode=${mode}&targeting=single&terrace&terrace-weather&scenery=frostmere-shelf`,
    )
    assert.ok((await sceneryImage).ok())
    assert.equal(
      await page.locator('#battlefield').getAttribute('data-battlefield-scenery'),
      'frostmere-shelf',
    )
    const board = page.locator('#battlefield [data-battle-terrace]')
    await board.waitFor()
    await board.locator('[data-battle-appearance-pose]').first().waitFor()
    const recruits = page.locator(
      '#battlefield button[aria-label*="occupied by Recruit"] > [data-team]',
    )
    if (mode === 'pve') {
      const recruitCount = await recruits.count()
      assert.ok(recruitCount > 0)
      for (const recruit of await recruits.all()) {
        await recruit.locator(':scope > [data-battle-appearance-pose]').waitFor()
      }
      assert.equal(
        await recruits.locator(':scope > [data-battle-appearance-pose]').count(),
        recruitCount,
      )
    }
    const measureTerrace = () =>
      board.evaluate((element) => {
        const tiles = [...element.querySelectorAll('button[data-battle-tile]')]
        const field = element.parentElement
        const bounds = element.getBoundingClientRect()
        const firstRow = tiles[0].getBoundingClientRect()
        const lastRow = tiles[tiles.length - 9].getBoundingClientRect()
        return {
          renderedTiles: tiles.length,
          widthRatio: bounds.width / field.clientWidth,
          backWidth: firstRow.width,
          frontWidth: lastRow.width,
          background: getComputedStyle(field).backgroundImage,
          allCentersTargetTheirTile: tiles.every((cell) => {
            const rect = cell.getBoundingClientRect()
            return (
              document
                .elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
                ?.closest('button[data-battle-tile]') === cell
            )
          }),
        }
      })
    const geometry = await measureTerrace()
    assert.equal(geometry.renderedTiles, 63)
    assert.ok(
      Math.abs(geometry.widthRatio - 0.86) < 0.01,
      `${mode} terrace should span 86% of the battlefield, got ${geometry.widthRatio}`,
    )
    assert.ok(geometry.frontWidth > geometry.backWidth)
    assert.match(geometry.background, /frostmere-shelf-arena-v01\.webp/)
    assert.equal(geometry.allCentersTargetTheirTile, true)
    assert.equal(await board.locator('[data-terrain-elevated="true"]').count(), 6)
    const relief = await board.evaluate((element) => {
      const display = (key) => {
        const cell = element.querySelector(`[data-battle-tile="${key}"]`)
        const token = cell.querySelector('[data-team]')
        return {
          lift: parseFloat(getComputedStyle(cell).getPropertyValue('--terrace-lift')),
          top: token ? parseFloat(getComputedStyle(token).top) : null,
          halfHeight: cell.clientHeight / 2,
          covered: parseFloat(getComputedStyle(cell).getPropertyValue('--terrace-covered')),
        }
      }
      return {
        summit: display('4:3'),
        behind: display('3:3'),
        cliff: display('3:4'),
        cliffs: Array.from(element.querySelectorAll('button[data-terrace-height]'), (cell) => {
          const face = cell.querySelector('[data-terrace-cliff]')
          const top = cell.querySelector('[data-terrace-relief]')
          if (!face || !top) throw new Error(`Missing relief for tile ${cell.dataset.battleTile}`)
          return {
            terrain: cell.dataset.terrain,
            faceCount: cell.querySelectorAll('[data-terrace-cliff]').length,
            material: getComputedStyle(face).backgroundImage,
            height: face.offsetHeight,
            elevation: Number(cell.dataset.terraceHeight),
            faceWidth: face.offsetWidth,
            tileWidth: cell.clientWidth,
            topWidth: top.offsetWidth,
            insideTile: [top, face, ...cell.querySelectorAll('[data-terrace-weather]')].every(
              (layer) =>
                layer.offsetTop >= 0 &&
                layer.offsetTop + layer.offsetHeight <= cell.clientHeight + 1,
            ),
          }
        }),
      }
    })
    assert.ok(relief.summit.lift > 0 && relief.summit.top < relief.summit.halfHeight)
    assert.ok(relief.cliff.lift > relief.summit.lift)
    assert.ok(relief.behind.covered > 0, 'A visible actor behind a higher summit has a silhouette')
    for (const cliff of relief.cliffs) {
      assert.equal(cliff.faceCount, 1)
      const material = cliff.terrain === 'open' ? `rise-${cliff.elevation}` : cliff.terrain
      assert.ok(cliff.material.includes(`/${material}-v04.webp`), cliff.material)
      assert.equal(cliff.faceWidth, cliff.tileWidth)
      assert.equal(cliff.topWidth, cliff.tileWidth)
      assert.equal(cliff.insideTile, true)
    }
    const elevations = [1, 2, 3].map(
      (height) => relief.cliffs.find((cliff) => cliff.elevation === height)?.height ?? 0,
    )
    assert.ok(elevations[0] > 0 && elevations[1] > elevations[0] && elevations[2] > elevations[1])
    const terrainMotion = () =>
      board.evaluate((element) => {
        function animates(selector, pseudo) {
          const layer = element.querySelector(selector)
          if (!layer) throw new Error(`Missing terrain layer ${selector}`)
          return getComputedStyle(layer, pseudo).animationName !== 'none'
        }
        const terrace = element.matches('[data-battle-terrace]')
          ? element
          : element.querySelector('[data-battle-terrace]')
        const stage = terrace?.parentElement
        if (!stage) throw new Error('Missing battlefield scenery')
        return {
          sky: getComputedStyle(stage, '::before').animationName !== 'none',
          rubble: animates('[data-terrace-relief="blocked"]', '::after'),
          frost: animates('[data-terrace-weather="frozen"]', '::after'),
          steam: animates('[data-terrace-weather="steam"]'),
          elevation: animates('[data-terrace-height="3"] [data-terrace-relief]'),
          difficult: animates('[data-terrace-relief="rough"]'),
        }
      })
    const checkTerrainMotion = async () => {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      const expected = {
        sky: true,
        rubble: true,
        frost: true,
        steam: true,
        elevation: false,
        difficult: false,
      }
      assert.deepEqual(await terrainMotion(), expected)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      assert.deepEqual(await terrainMotion(), {
        ...expected,
        sky: false,
        rubble: false,
        frost: false,
        steam: false,
      })
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
    await checkTerrainMotion()
    if (mode !== 'spectator') {
      await page.locator('[data-command-slot="move"]').click()
      await page.screenshot({ path: resolve(output, `terrace-${mode}-desktop.png`) })
      const destination = board.locator('button[data-reachable="true"]').first()
      const key = await destination.getAttribute('data-battle-tile')
      await destination.click()
      await page.waitForFunction(
        (tileKey) =>
          document
            .querySelector(`[data-battle-tile="${tileKey}"]`)
            ?.ariaLabel?.includes('occupied by Zei'),
        key,
      )
      assert.equal((await commits(page)).length, 1)
    } else {
      await page.screenshot({ path: resolve(output, 'terrace-spectator-desktop.png') })
      await tile(page, 4, 3).click()
      assert.equal((await commits(page)).length, 0)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await board.waitFor({ state: 'visible' })
    const mobileGeometry = await measureTerrace()
    assert.equal(mobileGeometry.renderedTiles, 63)
    assert.match(mobileGeometry.background, /frostmere-shelf-arena-v01\.webp/)
    assert.equal(mobileGeometry.allCentersTargetTheirTile, true)
    assert.ok(
      await board.locator('[data-terrace-relief="rise"]').count(),
      'Mobile preserves projected relief',
    )
    await checkTerrainMotion()
    await page.screenshot({ path: resolve(output, `terrace-${mode}-mobile.png`) })
    if (mode === 'pve') {
      const poses = recruits.locator(':scope > [data-battle-appearance-pose]')
      assert.ok(await recruits.count())
      await poses.last().waitFor({ timeout: 5000 })
      assert.equal(await poses.count(), await recruits.count())
    }
    cases++
    await page.close()
  }

  // Compass badges stay readable at board edges without changing portrait or meter geometry.
  for (const mode of ['pve', 'pvp', 'spectator']) {
    for (const viewport of [
      { width: 1366, height: 768 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport })
      page.setDefaultTimeout(10000)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(server.resolvedUrls.local[0] + `?mode=${mode}&compass=edges`)
      await page.locator('#battlefield').waitFor()
      await page
        .locator('#battlefield')
        .screenshot({ path: resolve(output, `${mode}-${viewport.width}-compass-edges.png`) })
      const mobile = await page.evaluate(
        () =>
          matchMedia(
            '(max-width: 820px), (max-width: 980px) and (max-height: 500px) and (pointer: coarse)',
          ).matches,
      )
      const badges = page.locator('[data-battle-facing-indicator="true"]')
      assert.equal(await badges.count(), 4, `${mode}: all living combatants use the shared compass`)
      const directions = []
      for (const badge of await badges.all()) {
        const geometry = await badge.evaluate((el) => {
          const tile = el.parentElement,
            token = tile.querySelector('[data-team]')
          const rect = (value) => value.getBoundingClientRect().toJSON()
          const tokenStyle = getComputedStyle(token)
          const hasStandingSprite = token.querySelector(':scope > [data-battle-appearance-pose]')
          const accent = document.createElement('span').style
          accent.color = tokenStyle.getPropertyValue('--battle-combatant-accent')
          return {
            badge: rect(el),
            token: rect(token),
            tile: rect(tile),
            terrace: tile.parentElement.hasAttribute('data-battle-terrace'),
            offsetLeft: el.offsetLeft,
            offsetTop: el.offsetTop,
            direction: el.dataset.facing,
            color: getComputedStyle(el).color,
            identity: hasStandingSprite ? accent.color : tokenStyle.borderTopColor,
            pointer: getComputedStyle(el).pointerEvents,
            radius: getComputedStyle(el).borderRadius,
            arrowTransform: getComputedStyle(el.querySelector('svg')).transform,
            svg: rect(el.querySelector('svg')),
          }
        })
        directions.push(geometry.direction)
        assert.ok(
          geometry.badge.width >= (mobile ? 8 : Math.min(12, geometry.token.width * 0.3)) &&
            geometry.badge.height >= (mobile ? 8 : Math.min(12, geometry.token.height * 0.3)) &&
            geometry.svg.width >= 6,
          `Expected readable facing for ${mode} at ${viewport.width}px. Badge ${geometry.badge.width.toFixed(2)} × ${geometry.badge.height.toFixed(2)} with ${geometry.svg.width.toFixed(2)}px arrow.`,
        )
        if (mobile)
          assert.ok(
            geometry.badge.width <= 10.1 && geometry.badge.height <= 10.1,
            'Mobile facing markers retain the approved compact size',
          )
        assert.ok(
          geometry.badge.width <= geometry.token.width * 0.5 &&
            geometry.svg.width <= geometry.badge.width,
          'Facing never overpowers its character portrait',
        )
        assert.equal(geometry.pointer, 'none')
        assert.equal(geometry.radius, '50%')
        assert.equal(geometry.color, geometry.identity, 'Facing identifies the same combatant')
        assert.ok(
          geometry.badge.left >= geometry.tile.left - 1 &&
            geometry.badge.right <= geometry.tile.right + 1,
        )
        assert.ok(
          geometry.terrace
            ? geometry.offsetTop >= 0 && geometry.offsetTop <= 3
            : geometry.badge.top >= geometry.tile.top &&
                geometry.badge.top <= geometry.tile.top + 3,
          'Facing sits inside the tile top-left',
        )
        assert.ok(
          geometry.terrace
            ? geometry.offsetLeft >= 0 && geometry.offsetLeft <= 3
            : geometry.badge.left >= geometry.tile.left &&
                geometry.badge.left <= geometry.tile.left + 3,
          'Facing is independent of portrait position',
        )
        const angle = {
          north: 'matrix(1, 0, 0, 1',
          east: 'matrix(0, 1, -1, 0',
          south: 'matrix(-1, 0, 0, -1',
          west: 'matrix(0, -1, 1, 0',
        }[geometry.direction]
        assert.ok(
          geometry.arrowTransform.startsWith(angle),
          'Arrow rotation matches recorded facing',
        )
        if (geometry.terrace)
          assert.ok(
            Math.abs(geometry.badge.width - geometry.badge.height) <= 1,
            'A projected facing badge remains round in screen space',
          )
      }
      assert.deepEqual(directions.sort(), ['east', 'north', 'south', 'west'])
      await page.emulateMedia({ reducedMotion: 'reduce' })
      assert.equal(
        await badges.first().evaluate((el) => getComputedStyle(el).animationName),
        'none',
      )
      if (mode === 'spectator') {
        const chat = page
          .locator('details')
          .filter({ has: page.getByText('Battle Chat', { exact: true }) })
        const summary = chat.locator('summary')
        await summary.click()
        assert.equal(await chat.getAttribute('open'), '')
        await chat.getByRole('textbox').waitFor()
        const bounds = await chat.evaluate((el) => ({
          summary: el.querySelector('summary').getBoundingClientRect().toJSON(),
          panel: el.querySelector('[class*="comms"]').getBoundingClientRect().toJSON(),
        }))
        assert.ok(
          bounds.panel.bottom <= bounds.summary.top - 4,
          'Chat stays above its close control',
        )
        assert.ok(
          bounds.panel.left >= 0 && bounds.panel.right <= viewport.width,
          'Chat stays within viewport width',
        )
        assert.ok(bounds.panel.top >= 0, 'Chat stays within viewport height')
        await page.screenshot({
          path: resolve(output, `spectator-${viewport.width}-chat-open.png`),
          fullPage: true,
        })
        await summary.click()
        assert.equal(await chat.getAttribute('open'), null)
        assert.equal(await chat.getByRole('textbox').isVisible(), false)
      }
      assert.equal((await commits(page)).length, 0, 'Presentation never issues a combat command')
      cases++
      await page.close()
    }
  }
  if (process.env.AV_TARGETING_ONLY_GROUND !== '1') {
    for (const mode of ['pve', 'pvp']) {
      for (const viewport of [
        { width: 1366, height: 768 },
        { width: 390, height: 844 },
      ]) {
        for (const targeting of [
          'single',
          'line',
          'circle1',
          'circle2',
          'ground-circle1',
          'all',
          'all-any',
          'all-ground',
          'heal',
          'buff',
          'legacy',
        ]) {
          const page = await browser.newPage({
            viewport,
            isMobile: viewport.width < 821,
            hasTouch: viewport.width < 821,
          })
          page.setDefaultTimeout(10000)
          page.on('pageerror', (error) => errors.push(`${mode}/${targeting}: ${error.message}`))
          await page.goto(server.resolvedUrls.local[0] + `?mode=${mode}&targeting=${targeting}`)
          await page.locator('[data-battle-combatant-card="local"]').waitFor()
          const original = await page.evaluate(() => structuredClone(window.fixtureBattle.snapshot))
          const arm = () => page.getByRole('button', { name: /^Selected Targeting Test,/ }).click()
          await arm()
          assert.equal(
            await page.locator('[data-battle-instruction-title]').innerText(),
            'Targeting Test',
          )
          const selector =
            targeting === 'heal'
              ? '[data-heal-target="true"]'
              : targeting === 'all-ground' || targeting === 'ground-circle1'
                ? '[data-ground-path="true"]'
                : targeting === 'buff' || targeting === 'all-any'
                  ? '[data-buff-path="true"]'
                  : '[data-attack-path="true"]'
          const count =
            targeting === 'single'
              ? 4
              : targeting === 'all-any'
                ? 4
                : targeting === 'line'
                  ? 12
                  : targeting === 'circle1' || targeting === 'ground-circle1'
                    ? 8
                    : targeting === 'circle2'
                      ? 24
                      : targeting === 'all-ground'
                        ? 63
                        : targeting === 'legacy'
                          ? null
                          : 2
          if (count !== null)
            await page
              .waitForFunction(
                ({ selector, count }) =>
                  document.querySelectorAll('#battlefield button' + selector).length === count,
                { selector, count },
              )
              .catch(async (error) => {
                throw new Error(
                  `${mode}/${viewport.width}/${targeting}: expected ${count} ${selector} tiles; found ${await page.locator('#battlefield button' + selector).count()}; ${await page.locator('[data-battle-notice]').innerText()}`,
                  { cause: error },
                )
              })
          await page
            .waitForFunction(() => window.forecasts?.length > 0)
            .catch(async (error) => {
              throw new Error(
                `${mode}/${viewport.width}/${targeting}: missing forecast; ${await page.locator('[data-battle-notice]').innerText()}; errors ${errors.join('; ')}`,
                { cause: error },
              )
            })
          assert.deepEqual(
            await page.evaluate(() => window.fixtureBattle.snapshot),
            original,
            'Arming and forecasting leave state and RNG unchanged',
          )
          assert.equal((await commits(page)).length, 0)
          if (count !== null)
            assert.equal(
              await page.locator('#battlefield button' + selector).count(),
              count,
              'Automatic recipient detection keeps potential geometry',
            )
          const fill = await page
            .locator('#battlefield button' + selector)
            .first()
            .evaluate((button) => getComputedStyle(button, '::after').backgroundColor)
          assert.equal(
            fill,
            targeting === 'heal'
              ? 'rgba(102, 218, 143, 0.5)'
              : targeting === 'all-ground' || targeting === 'ground-circle1'
                ? 'rgba(222, 117, 34, 0.3)'
                : targeting === 'buff' || targeting === 'all-any'
                  ? 'rgba(108, 145, 198, 0.5)'
                  : 'rgba(189, 38, 58, 0.22)',
          )
          if (targeting.includes('circle')) {
            assert.equal(await tile(page, 3, 3).getAttribute('data-self-target'), null)
            assert.equal(await tile(page, 3, 3).getAttribute('data-target'), null)
            assert.equal(
              await tile(page, 3, 3).evaluate(
                (button) => getComputedStyle(button, '::after').content,
              ),
              'none',
              'Circle caster tile has no selection fill',
            )
          }
          if (targeting === 'circle1' || targeting === 'ground-circle1' || targeting === 'single') {
            assert.equal(
              await tile(page, 5, 3).getAttribute('data-target'),
              null,
              'Out-of-footprint occupied tiles have no target outline',
            )
          }
          await page.screenshot({
            path: resolve(output, `${mode}-${viewport.width}-${targeting}.png`),
            fullPage: true,
          })
          const forecasts = await page.evaluate(() =>
            window.forecasts.filter((row) => row.preview.legal),
          )
          if (targeting === 'all')
            assert.deepEqual(forecasts[0].preview.affectedCombatantIds.slice().sort(), [
              'enemy-one',
              'enemy-two',
            ])
          if (targeting === 'all-any')
            assert.equal(forecasts[0].preview.affectedCombatantIds.length, 4)
          if (targeting === 'heal' || targeting === 'buff')
            assert.deepEqual(forecasts[0].preview.affectedCombatantIds.slice().sort(), [
              'ally',
              'character:player',
            ])
          if (targeting === 'all-ground') {
            assert.equal(forecasts[0].preview.affectedTiles.length, 63)
            const outcomes = await page.locator('[data-battle-preview-lane="outcomes"]').innerText()
            assert.match(outcomes, /Frozen Ground · 63 tiles · 2 rounds/)
            assert.equal((outcomes.match(/63 tiles/g) ?? []).length, 1)
            assert.doesNotMatch(outcomes, /caster’s enemies only|both teams|Airborne exempt/)
            assert.ok(
              outcomes.length < 3500,
              'Ground preview summarizes terrain instead of listing every tile',
            )
          }
          if (targeting === 'legacy') {
            assert.equal(
              await page.evaluate(() => window.targetingDefinition.target.geometryVersion),
              undefined,
            )
            assert.ok(
              forecasts.every(
                (row) =>
                  row.intent.target.kind !== 'direction' && row.intent.target.kind !== 'activate',
              ),
            )
          }
          if (targeting === 'single') {
            // A forced move leaves no red single-unit targeting cue on the vacated tile.
            await page.locator('[data-command-slot="attack"]').click()
            await page.waitForFunction(
              () =>
                getComputedStyle(
                  document.querySelector('#battlefield button[aria-label^="Tile 5, 4;"]'),
                  '::after',
                ).backgroundColor === 'rgba(189, 38, 58, 0.22)',
            )
            await page.evaluate(() => {
              window.fixtureBattle = {
                ...window.fixtureBattle,
                battleVersion: window.fixtureBattle.battleVersion + 1,
                snapshot: {
                  ...window.fixtureBattle.snapshot,
                  tactical: {
                    ...window.fixtureBattle.snapshot.tactical,
                    placements: window.fixtureBattle.snapshot.tactical.placements.map((row) =>
                      row.combatantId === 'enemy-one' ? { ...row, position: { x: 3, y: 2 } } : row,
                    ),
                  },
                },
              }
              window.publishBattle()
            })
            await page.waitForFunction(
              () =>
                document.querySelector('#battlefield button[aria-label^="Tile 5, 4;"]')?.style
                  .borderColor === '',
            )
            await arm()
            await page.waitForFunction(
              () =>
                document.querySelector('#battlefield button[aria-label^="Tile 5, 4;"]')?.dataset
                  .attackPath === 'true',
            )
            assert.equal(
              await tile(page, 4, 3).getAttribute('data-attack-path'),
              'true',
              'An empty in-range tile keeps the potential glow',
            )
            assert.equal(
              await tile(page, 4, 3).getAttribute('data-target'),
              null,
              'The moved unit leaves no target outline',
            )
            assert.equal(
              await tile(page, 4, 3).evaluate((button) => button.style.borderColor),
              '',
              'The vacated tile has no stale inline target border',
            )
            assert.equal(await tile(page, 5, 4).getAttribute('data-attack-path'), null)
            assert.equal(
              await tile(page, 5, 4).evaluate(
                (button) => getComputedStyle(button, '::after').content,
              ),
              'none',
            )
            await page.getByRole('button', { name: 'Cancel Action', exact: true }).click()
            assert.equal(
              await page.locator('#battlefield button[data-attack-path="true"]').count(),
              0,
            )
            assert.deepEqual(
              await tile(page, 4, 3).evaluate((button) => ({
                border: button.style.borderColor,
                background: button.style.backgroundColor,
                shadow: button.style.boxShadow,
                glow: getComputedStyle(button, '::after').content,
              })),
              { border: '', background: '', shadow: '', glow: 'none' },
              'Cancel clears the potential glow and all stale target overrides',
            )
          }
          if (targeting === 'line') {
            // Mouse hover previews one cast while every legal potential lane remains visible.
            if (viewport.width > 821) {
              await tile(page, 6, 3).hover()
              await page.waitForFunction(
                () =>
                  document.querySelectorAll('#battlefield button[data-attack-path="true"]')
                    .length === 12,
              )
              assert.equal((await commits(page)).length, 0)
              await page.mouse.move(0, 0)
              await page.waitForFunction(
                () =>
                  document.querySelectorAll('#battlefield button[data-attack-path="true"]')
                    .length === 12,
              )
            }
            for (const [direction, key, dx, dy] of [
              ['north', 'ArrowUp', 0, -1],
              ['east', 'KeyD', 1, 0],
              ['south', 'ArrowDown', 0, 1],
              ['west', 'KeyA', -1, 0],
            ]) {
              await page.evaluate(
                ({ original, dx, dy }) => {
                  const snapshot = structuredClone(original)
                  snapshot.tactical.placements = snapshot.tactical.placements.map((row) => ({
                    ...row,
                    position:
                      row.combatantId === 'enemy-one'
                        ? { x: 3 + dx, y: 3 + dy }
                        : row.combatantId === 'enemy-two'
                          ? { x: 3 + dx * 2, y: 3 + dy * 2 }
                          : row.combatantId === 'ally'
                            ? { x: 0, y: 0 }
                            : row.position,
                  }))
                  window.fixtureBattle = {
                    ...window.fixtureBattle,
                    battleVersion: window.fixtureBattle.battleVersion + 1,
                    snapshot,
                  }
                  window.receipts = []
                  window.publishBattle()
                },
                { original, dx, dy },
              )
              await arm()
              const version = await page.evaluate(() => window.fixtureBattle.battleVersion)
              await page.keyboard.press(key)
              await page.waitForFunction(
                (version) => window.fixtureBattle.battleVersion > version,
                version,
              )
              await page.waitForFunction(
                () => !document.querySelector('[data-battle-execution-pending="true"]'),
              )
              const command = (await commits(page)).at(-1)
              assert.deepEqual(command.body.intent.target, { kind: 'direction', direction })
              const recipients = await page.evaluate(() =>
                window.receipts
                  .filter(
                    (event) =>
                      (event.event === 'damage_applied' && event.amount > 0) ||
                      event.event === 'combat_accuracy_resolved',
                  )
                  .map((event) => event.targetCombatantId),
              )
              assert.deepEqual(
                [...new Set(recipients)].sort(),
                ['enemy-one', 'enemy-two'],
                'The same command resolves both occupants in the full lane, including legitimate misses',
              )
            }
            // Preview failures retain armed potential coverage; stale views cannot advertise outcomes.
            for (const failure of ['http', 'network', 'stale']) {
              await page.evaluate(
                ({ original, failure }) => {
                  window.previewFailure = failure
                  window.fixtureBattle = {
                    ...window.fixtureBattle,
                    battleVersion: window.fixtureBattle.battleVersion + 1,
                    snapshot: structuredClone(original),
                  }
                  window.publishBattle()
                },
                { original, failure },
              )
              await arm()
              await page.waitForFunction(
                () =>
                  document.querySelectorAll('#battlefield button[data-attack-path="true"]')
                    .length === 12,
              )
              await page.waitForFunction(() =>
                document
                  .querySelector('[data-battle-notice]')
                  ?.textContent.match(/unavailable|connection failed|out of date/),
              )
              assert.equal(
                await page.locator('#battlefield button[data-attack-path="true"]').count(),
                12,
                'Forecast failure retains the armed targeting geometry',
              )
              assert.deepEqual(await page.evaluate(() => window.fixtureBattle.snapshot), original)
              if (failure === 'stale') {
                assert.equal(
                  await page
                    .getByRole('progressbar', { name: 'Action Economy remaining' })
                    .locator('i')
                    .count(),
                  0,
                  'A stale forecast clears proposed AP without disarming the action',
                )
                assert.equal(await page.locator('[data-battle-proposed-resource]').count(), 0)
              }
            }
            await page.evaluate(() => {
              window.previewFailure = null
            })
            const previewCount = await page.evaluate(() => window.forecasts.length)
            const commandsBeforeRetry = (await commits(page)).length
            // A valid non-touch pointer gesture requests a new forecast without committing.
            await tile(page, 6, 3).hover()
            await page.waitForFunction(
              (before) =>
                window.forecasts.length > before &&
                /forecast ready/.test(
                  document.querySelector('[data-battle-notice]')?.textContent ?? '',
                ),
              previewCount,
            )
            assert.equal(
              await page
                .getByRole('progressbar', { name: 'Action Economy remaining' })
                .locator('i')
                .count(),
              1,
              'A fresh matching forecast restores proposed spending',
            )
            assert.equal((await commits(page)).length, commandsBeforeRetry)
            assert.deepEqual(await page.evaluate(() => window.fixtureBattle.snapshot), original)
            // A diagonal touch/click cannot invent a Line direction or submit a command.
            const priorCommands = (await commits(page)).length
            await tile(page, 4, 4).click()
            assert.equal((await commits(page)).length, priorCommands)
            assert.match(await page.locator('[data-battle-notice]').innerText(), /straight lane/)
            await page.keyboard.press('Escape')
            assert.equal(
              await page.locator('#battlefield button[data-attack-path="true"]').count(),
              0,
            )
            await page.waitForFunction(
              () => document.activeElement?.dataset.battleKeyboardFocusRoot === 'true',
            )
            assert.equal(
              await page.evaluate(() => document.activeElement?.dataset.battleKeyboardFocusRoot),
              'true',
            )
            await page.keyboard.press('Digit1')
            assert.equal(
              await page
                .locator('[data-battle-layout="refined"]')
                .getAttribute('data-battle-action-mode'),
              'move',
              'Cancel restores direct keyboard commands without a click',
            )
          }
          cases++
          await page.close()
        }
        const airbornePage = await browser.newPage({
          viewport,
          isMobile: viewport.width < 821,
          hasTouch: viewport.width < 821,
        })
        airbornePage.on('pageerror', (error) => errors.push(`${mode}/airborne: ${error.message}`))
        await airbornePage.goto(
          server.resolvedUrls.local[0] + `?mode=${mode}&targeting=single&airborne=1`,
        )
        await airbornePage.locator('[data-battle-combatant-card="local"]').waitFor()
        await airbornePage.evaluate(() => {
          const state = window.fixtureBattle.snapshot
          window.fixtureBattle = {
            ...window.fixtureBattle,
            battleVersion: window.fixtureBattle.battleVersion + 1,
            snapshot: {
              ...state,
              airborneJumpPolicyVersion: 1,
              statusState: state.statusState.map((row) =>
                row.combatantId === 'character:player'
                  ? {
                      ...row,
                      statuses: [
                        ...row.statuses,
                        {
                          statusId: 'airborne',
                          statusVersion: 1,
                          stacks: 1,
                          remainingOwnerTurnStarts: 2,
                          sourceCombatantId: 'character:player',
                        },
                      ],
                    }
                  : row,
              ),
              tactical: {
                ...state.tactical,
                tiles: state.tactical.tiles.map((row) =>
                  (row.position.x === 3 && row.position.y === 2) ||
                  (row.position.x === 4 && row.position.y === 3)
                    ? { ...row, elevation: 3 }
                    : row,
                ),
              },
            },
          }
          window.publishBattle()
        })
        await airbornePage.getByRole('button', { name: /^Selected Targeting Test,/ }).click()
        await tile(airbornePage, 4, 3).click()
        await airbornePage.waitForFunction(() =>
          window.receipts?.some((event) => event.event === 'damage_applied'),
        )
        assert.ok(
          await airbornePage.evaluate(() =>
            window.forecasts.some((forecast) => forecast.preview.legal),
          ),
          'Airborne Attack preview and commit reach elevation3',
        )
        await airbornePage.locator('[data-command-slot="move"]').click()
        await tile(airbornePage, 3, 2).click()
        await airbornePage.waitForFunction(() =>
          window.fixtureBattle.snapshot.tactical.placements.some(
            (row) =>
              row.combatantId === 'character:player' &&
              row.position.x === 3 &&
              row.position.y === 2,
          ),
        )
        assert.equal(
          await airbornePage.evaluate(
            () =>
              window.fixtureBattle.snapshot.statBridge.combatants.find(
                (row) => row.combatantId === 'character:player',
              ).jump,
          ),
          1,
          'Airborne does not rewrite saved Jump',
        )
        assert.equal(
          await airbornePage.evaluate(
            () => window.fixtureBattle.snapshot.tactical.movementProfiles[0].maxElevationStep,
          ),
          1,
          'Committed movement preserves the saved profile',
        )
        await airbornePage.screenshot({
          path: resolve(output, `${mode}-${viewport.width}-airborne-height3.png`),
        })
        await airbornePage.evaluate(() => {
          const state = window.fixtureBattle.snapshot
          window.fixtureBattle = {
            ...window.fixtureBattle,
            battleVersion: window.fixtureBattle.battleVersion + 1,
            snapshot: {
              ...state,
              statusState: state.statusState.map((row) =>
                row.combatantId === 'character:player'
                  ? {
                      ...row,
                      statuses: row.statuses.filter((status) => status.statusId !== 'airborne'),
                    }
                  : row,
              ),
            },
          }
          window.publishBattle()
        })
        await airbornePage.locator('[data-command-slot="move"]').click()
        await tile(airbornePage, 3, 3).click()
        await airbornePage.waitForFunction(() =>
          window.fixtureBattle.snapshot.tactical.placements.some(
            (row) =>
              row.combatantId === 'character:player' &&
              row.position.x === 3 &&
              row.position.y === 3,
          ),
        )
        await airbornePage.screenshot({
          path: resolve(output, `${mode}-${viewport.width}-airborne-expired-descent.png`),
        })
        await airbornePage.evaluate(() => {
          const state = window.fixtureBattle.snapshot
          window.fixtureBattle = {
            ...window.fixtureBattle,
            battleVersion: window.fixtureBattle.battleVersion + 1,
            snapshot: {
              ...state,
              terrainOverlays: [
                {
                  kind: 'frozen',
                  position: { x: 2, y: 2 },
                  remainingRoundBoundaries: 2,
                  sourceCombatantId: 'character:player',
                  frozenGroundPolicyVersion: 1,
                },
              ],
            },
          }
          window.publishBattle()
        })
        await airbornePage.locator('[data-command-slot="inspect"]').click()
        await tile(airbornePage, 2, 2).click()
        const groundNotice = await airbornePage
          .locator('[data-battle-preview-lane="outcomes"], [data-battle-preview-inspect] > p')
          .innerText()
        assert.match(groundNotice, /Frozen Ground terrain · 2 rounds remaining/)
        assert.doesNotMatch(groundNotice, /Adds 10 AP|Airborne|caster’s enemies/)
        assert.match(await tile(airbornePage, 2, 2).getAttribute('aria-label'), /Adds 10 AP/)
        await airbornePage.screenshot({
          path: resolve(output, `${mode}-${viewport.width}-compact-ground-inspect.png`),
        })
        cases++
        await airbornePage.close()
      }
    }
    for (const viewport of [
      { width: 1366, height: 768 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({ viewport })
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(server.resolvedUrls.local[0] + '?mode=spectator&targeting=all')
      await page.locator('main[data-pvp-spectator="true"]').waitFor()
      assert.equal(await page.locator('[data-battle-command="basic-attack"]').count(), 0)
      assert.equal(await page.locator('#battlefield button[data-attack-path="true"]').count(), 0)
      assert.equal((await commits(page)).length, 0)
      assert.ok(!(await page.locator('body').innerText()).includes('rngSeed'))
      await page.screenshot({
        path: resolve(output, `spectator-${viewport.width}.png`),
        fullPage: true,
      })
      cases++
      await page.close()
    }
  }
  for (const mode of ['pve', 'pvp', 'spectator'])
    for (const viewport of [
      { width: 1366, height: 768 },
      { width: 390, height: 844 },
    ])
      for (const preset of ['embers', 'frost', 'arcane-pulse']) {
        const page = await browser.newPage({ viewport })
        page.on('pageerror', (error) => errors.push(error.message))
        await page.goto(server.resolvedUrls.local[0] + `?mode=${mode}&ground=${preset}`)
        const layers = page.locator('[data-ground-area-id="ground.area.fixture"]')
        await layers.first().waitFor()
        assert.equal(await layers.count(), 2)
        assert.equal(await page.locator('[data-ground-area-phase="pending"]').count(), 2)
        await page.screenshot({
          path: resolve(output, `${mode}-${viewport.width}-${preset}-pending.png`),
          fullPage: true,
        })
        if (mode !== 'spectator') {
          await page.evaluate(() => {
            const next = structuredClone(window.fixtureBattle)
            next.battleVersion++
            next.snapshot.tactical.battle.round = 2
            window.fixtureBattle = next
            window.publishBattle()
          })
          await page.locator('[data-ground-area-phase="active"]').first().waitFor()
          assert.equal(await layers.count(), 2)
          assert.equal(await layers.first().getAttribute('data-ground-area-preset'), preset)
          const effect = await layers
            .first()
            .locator('i')
            .evaluate((el) => ({
              animation: getComputedStyle(el).animationName,
              texture: getComputedStyle(el.parentElement, '::before').animationName,
              mask: getComputedStyle(el.parentElement).maskImage,
              border: getComputedStyle(el.parentElement).borderTopWidth,
              pointer: getComputedStyle(el.parentElement).pointerEvents,
              zIndex: getComputedStyle(el.parentElement).zIndex,
            }))
          assert.notEqual(effect.animation, 'none')
          assert.notEqual(effect.texture, 'none')
          assert.match(effect.mask, /radial-gradient/)
          assert.equal(effect.border, '0px')
          assert.equal(effect.pointer, 'none')
          assert.equal(effect.zIndex, '1')
          if (preset === 'embers' || preset === 'arcane-pulse') {
            const boundaryOpacity = await layers
              .first()
              .locator('i')
              .evaluate((el) => {
                const animation = el.getAnimations()[0]
                animation.pause()
                const duration = Number(animation.effect.getTiming().duration)
                return [0, duration, duration * 2].map((time) => {
                  animation.currentTime = time
                  return Number(getComputedStyle(el).opacity)
                })
              })
            assert.deepEqual(boundaryOpacity, [0, 0, 0])
          }

          await page.screenshot({
            path: resolve(output, `${mode}-${viewport.width}-${preset}-active.png`),
            fullPage: true,
          })
          await page.emulateMedia({ reducedMotion: 'reduce' })
          assert.equal(
            await layers
              .first()
              .locator('i')
              .evaluate((el) => getComputedStyle(el).animationName),
            'none',
          )
          await page.evaluate(() => {
            const next = structuredClone(window.fixtureBattle)
            next.battleVersion++
            next.snapshot.tactical.battle.round = 5
            window.fixtureBattle = next
            window.publishBattle()
          })
          await page.waitForFunction(
            () =>
              document.querySelectorAll('[data-ground-area-id="ground.area.fixture"]').length === 0,
          )
        }
        assert.equal(
          (await commits(page)).length,
          0,
          'Ground render phases issue no combat command',
        )
        cases++
        await page.close()
      }
  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport })
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(server.resolvedUrls.local[0] + '?mode=master-ground')
    assert.equal(await page.getByLabel('Persistent ground effect', { exact: true }).count(), 0)
    assert.equal(
      await page.getByLabel('Ground duration (rounds)', { exact: true }).inputValue(),
      '2',
    )
    assert.equal(await page.getByLabel('Ground affects', { exact: true }).inputValue(), 'all')
    await page.getByRole('tab', { name: 'Range & Area', exact: true }).click()
    assert.equal(
      await page
        .locator('[role="tabpanel"]:visible')
        .getByLabel('Ground duration (rounds)', { exact: true })
        .count(),
      0,
    )
    await page.getByRole('tab', { name: 'Effects', exact: true }).click()
    const groundCard = page.locator('details[data-effect-collapsible]').filter({
      has: page.getByLabel('Ground duration (rounds)', { exact: true }),
    })
    assert.equal(await groundCard.count(), 1, 'shared Ground controls belong to one effect card')
    assert.equal(await groundCard.getAttribute('open'), null)
    await openGroundEffectParameters(page)
    assert.equal(
      await groundCard.getByLabel('Ground duration (rounds)', { exact: true }).isVisible(),
      true,
    )
    assert.equal(await groundCard.getByLabel('Ground affects', { exact: true }).count(), 1)
    assert.equal(await groundCard.getByLabel('Ground animation', { exact: true }).count(), 1)
    await groundCard.getByLabel('Ground duration (rounds)', { exact: true }).fill('4')
    await page.getByLabel('Ground animation', { exact: true }).selectOption('frost')
    assert.equal(await page.getByLabel('Ground activation', { exact: true }).count(), 0)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      'Ground editor fits its viewport without horizontal overflow',
    )
    const draft = JSON.parse(await page.locator('[data-ground-draft]').innerText())
    assert.equal(draft.durationRounds, 4)
    assert.equal(draft.visualPresetId, 'frost')
    assert.equal(draft.timing, undefined)
    assert.deepEqual(draft.entryEffectOrdinals, [0, 1])
    assert.equal(draft.placementTimingVersion, 1)
    await page.getByLabel('Ground affects', { exact: true }).selectOption('self')
    assert.equal(
      JSON.parse(await page.locator('[data-ground-draft]').innerText()).targetTeams,
      'self',
    )
    assert.equal(
      await page
        .locator('[aria-label="Ground animation preview"] [data-ground-area-preset="frost"]')
        .count(),
      1,
    )
    await page.screenshot({
      path: resolve(output, `master-${viewport.width}-ground-editor.png`),
      fullPage: true,
    })
    const targets = page.getByLabel('Target', { exact: true })
    for (let index = 0; index < (await targets.count()); index++) {
      const panel = targets.nth(index).locator('xpath=ancestor::details[@data-effect-collapsible]')
      if ((await panel.getAttribute('open')) === null)
        await panel.locator(':scope > summary').click()
      await targets.nth(index).selectOption('enemy')
    }
    assert.equal(await page.getByLabel('Ground duration (rounds)', { exact: true }).count(), 0)
    assert.equal(await page.getByLabel('Ground animation', { exact: true }).count(), 0)
    assert.equal(await page.getByLabel('Ground affects', { exact: true }).count(), 0)
    assert.equal(await page.locator('[data-ground-draft]').innerText(), '')
    await targets.first().selectOption('ground')
    await targets.last().selectOption('ground')
    assert.equal(
      JSON.parse(await page.locator('[data-ground-draft]').innerText()).durationRounds,
      2,
    )
    cases++
    await page.close()
  }
  for (const width of [1366, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(server.resolvedUrls.local[0] + '?mode=master-resonance')
    await page.getByLabel('Requirement type', { exact: true }).waitFor()
    assert.equal(
      await page.getByText('Resolve compatibility before publishing', { exact: true }).count(),
      0,
    )
    const requirements = page.locator('[data-resonance-requirements="true"]')
    assert.equal(
      await requirements.getByLabel('Requirement type', { exact: true }).inputValue(),
      'automatic',
    )
    assert.equal(await page.getByLabel('Requirement target', { exact: true }).count(), 0)
    const event = requirements.getByLabel('Automatic activation', { exact: true })
    assert.equal(await event.locator('option').count(), 11)
    assert.equal(
      await event
        .locator('option[value="condition-entry"], option[value="requirements-met"]')
        .count(),
      0,
    )
    await event.selectOption('damage-taken')
    const report = page.locator('[data-resonance-parameters]')
    await page.waitForFunction(() =>
      document.querySelector('[data-resonance-parameters]')?.textContent.includes('Damage Taken'),
    )
    assert.match(await report.innerText(), /Requirements\s+Damage Taken/)
    await requirements.getByLabel('Requirement type', { exact: true }).selectOption('tags')
    await requirements.getByLabel('Requirement tag', { exact: true }).selectOption('wet')
    assert.equal(
      await requirements.getByLabel('Requirement target', { exact: true }).isVisible(),
      true,
    )
    assert.equal(await event.count(), 0)
    assert.match(await report.innerText(), /Requirements\s+Drenched \[Self\]/)
    await requirements.getByLabel('Requirement type', { exact: true }).selectOption('automatic')
    assert.equal(await requirements.getByLabel('Requirement target', { exact: true }).count(), 0)
    assert.match(await report.innerText(), /Requirements\s+Your Turn Starts/)
    const draft = JSON.parse(await page.locator('[data-resonance-draft]').innerText())
    assert.equal(draft.ability.behaviors[0].requirements, null)
    assert.equal(draft.ability.behaviors[0].automaticTrigger, 'turn-started')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({
      path: resolve(output, `master-${width}-resonance-requirements.png`),
      fullPage: true,
    })
    cases++
    await page.close()
  }
  for (const width of [1366, 390])
    for (const kind of ['skill', 'resonance']) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        isMobile: width < 821,
        hasTouch: width < 821,
      })
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(server.resolvedUrls.local[0] + `?mode=master-move&author-kind=${kind}`)
      const range = page.getByRole('group', { name: 'Range & Area', exact: true })
      await range.getByLabel('Move elevation', { exact: true }).fill('2')
      await range.getByLabel('Move requires line of sight', { exact: true }).check()
      let draft = JSON.parse(await page.locator('[data-move-draft]').innerText())
      assert.equal(draft.ability.behaviors[0].effects[0].payload.maximumElevation, 2)
      assert.equal(draft.ability.behaviors[0].effects[0].payload.requiresLineOfSight, true)
      await page.reload()
      assert.equal(await page.getByLabel('Move elevation', { exact: true }).inputValue(), '2')
      assert.equal(
        await page.getByLabel('Move requires line of sight', { exact: true }).isChecked(),
        true,
      )
      await page.getByRole('tab', { name: 'Effects', exact: true }).click()
      await page.getByLabel('New effect', { exact: true }).selectOption('damage')
      await page.getByRole('button', { name: 'Add new effect', exact: true }).click()
      const damage = page
        .locator('details[data-effect-collapsible]')
        .filter({ has: page.getByLabel('Target', { exact: true }) })
      await damage.locator('summary').click()
      await damage.getByLabel('Target', { exact: true }).selectOption('enemy')
      await damage.getByLabel('Target', { exact: true }).selectOption('self')
      draft = JSON.parse(await page.locator('[data-move-draft]').innerText())
      assert.equal(draft.ability.behaviors[0].effects[1].payload.target, 'self')
      assert.equal(draft.ability.behaviors[0].effects[1].payload.recipient, 'actor')
      await page.screenshot({
        path: resolve(output, `master-${kind}-${width}-move-range.png`),
        fullPage: true,
      })
      cases++
      await page.close()
    }
  assert.deepEqual(errors, [])
  await fs.writeFile(
    resolve(output, 'results.json'),
    JSON.stringify(
      {
        cases,
        errors,
        scope:
          'Local production components with canonical kernel forecasts/commands; not an authenticated Production test.',
      },
      null,
      2,
    ) + '\n',
  )
  console.log(`${cases} production-component targeting cases passed. Screenshots: ${output}`)
} finally {
  await browser.close()
  await server.close()
}
