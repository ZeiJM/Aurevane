// Mount production battle controls and artwork; all server responses are local fixtures.
// Run: pnpm --filter @aurevane/web exec node scripts/battle-ally-inspection-browser-regression.mjs
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const { createServer } = await import(
  pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] }))
)
const { chromium } = require(
  require.resolve('playwright', { paths: [require.resolve('@playwright/test')] }),
)
const web = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const root = resolve(web, '../..')
const fixture = await fs.mkdtemp(resolve(tmpdir(), 'battle-ally-inspection-'))
const output = process.env.AV_ALLY_INSPECTION_EVIDENCE_DIR || resolve(fixture, 'evidence')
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
try {
  for (const mode of ['pve', 'pvp']) {
    for (const viewport of [
      { width: 1366, height: 768 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({
        viewport,
        isMobile: viewport.width < 821,
        hasTouch: viewport.width < 821,
      })
      page.setDefaultTimeout(5000)
      page.on('pageerror', (error) => {
        errors.push(error.message)
        console.error(`${mode} ${viewport.width}: ${error.message}`)
      })
      await page.goto(server.resolvedUrls.local[0] + `?mode=${mode}`, { timeout: 30_000 })
      const local = page.locator('[data-battle-combatant-card="local"]')
      const enemy = page.locator('[data-battle-combatant-card="selected"]')
      const tile = (name) =>
        page
          .locator('#battlefield')
          .getByRole('button', { name: new RegExp(`occupied by ${name}`) })
      const command = (name) => page.locator(`[data-battle-command="${name}"]`)
      const expectName = async (card, name) => {
        await page.waitForFunction(
          ({ role, name }) =>
            document
              .querySelector(`[data-battle-combatant-card="${role}"]`)
              ?.getAttribute('aria-label') === `${name} battle summary`,
          { role: await card.getAttribute('data-battle-combatant-card'), name },
        )
      }
      const commits = () =>
        page.evaluate(() =>
          window.calls.filter((call) => /\/(commit|intents|final-turn)$/.test(call.path)),
        )
      await local.waitFor({ state: 'attached' })
      await tile('Ally 1').click()
      await expectName(local, 'Ally 1')
      assert.equal(await local.getByRole('meter', { name: 'HP 90 / 100', exact: true }).count(), 1)
      assert.equal(await local.getByRole('meter', { name: 'MP 40 / 50', exact: true }).count(), 1)
      assert.deepEqual(await commits(), [], 'Inspection spends no AP and submits no command')
      assert.equal(
        await page
          .getByRole('progressbar', { name: 'Action Economy remaining' })
          .getAttribute('aria-valuenow'),
        '100',
      )
      await expectName(enemy, 'Recruit 1')
      await page.getByRole('button', { name: /^Selected Mend,/ }).click()
      const allyTile = tile('Ally 1')
      await page.waitForFunction(() =>
        [...document.querySelectorAll('#battlefield button')].some(
          (button) =>
            button.getAttribute('aria-label')?.includes('occupied by Ally 1') &&
            button.getAttribute('data-heal-target') === 'true',
        ),
      )
      const healingFill = await allyTile.evaluate((button) => {
        const overlay = getComputedStyle(button, '::after')
        const token = button.querySelector(':scope > [data-team]')
        return {
          color: overlay.backgroundColor,
          inset: [overlay.top, overlay.right, overlay.bottom, overlay.left],
          pointerEvents: overlay.pointerEvents,
          zIndex: Number(overlay.zIndex),
          tokenZIndex: token ? Number(getComputedStyle(token).zIndex) : null,
        }
      })
      assert.equal(healingFill.color, 'rgba(102, 218, 143, 0.5)')
      assert.deepEqual(healingFill.inset, ['0px', '0px', '0px', '0px'])
      assert.equal(healingFill.pointerEvents, 'none')
      assert.ok(
        healingFill.tokenZIndex > healingFill.zIndex,
        'The ally portrait/ring remain above the healing fill',
      )
      assert.equal(
        await tile('Recruit 1').getAttribute('data-heal-target'),
        'true',
        'Potential healing range includes in-range tiles independently of their occupants',
      )
      assert.deepEqual(await commits(), [], 'Arming ally healing submits no command')
      await tile('Recruit 1').click()
      assert.deepEqual(
        await commits(),
        [],
        'An ineligible enemy inside healing reach cannot submit a cast',
      )
      const selfSelectionPaint = () =>
        tile('Zei').evaluate((button) => {
          const board = button.parentElement
          const terrace = board.hasAttribute('data-battle-terrace')
          return {
            fill: getComputedStyle(button, '::after').backgroundColor,
            border: getComputedStyle(button).borderColor,
            shadow: getComputedStyle(button).boxShadow,
            texture: getComputedStyle(terrace ? board.parentElement : button).backgroundImage,
            scenery: button.closest('#battlefield').dataset.battlefieldScenery,
            terrace,
            position: getComputedStyle(button).position,
            pointerEvents: getComputedStyle(button).pointerEvents,
            recovery: button.getAttribute('data-heal-target'),
          }
        })
      let healingPaint
      for (const [name, recovery] of [
        ['Sacred Guard', true],
        ['Steady Footing', false],
      ]) {
        await page.getByRole('button', { name: new RegExp(`^Selected ${name},`) }).click()
        await page.waitForFunction((recovery) => {
          const button = [...document.querySelectorAll('#battlefield button')].find((button) =>
            button.getAttribute('aria-label')?.includes('occupied by Zei'),
          )
          const expectedBorder = recovery ? 'rgb(102, 218, 143)' : 'rgb(108, 145, 198)'
          return (
            button?.getAttribute('data-self-target') === 'true' &&
            (button.getAttribute('data-heal-target') === 'true') === recovery &&
            getComputedStyle(button).borderColor === expectedBorder &&
            getComputedStyle(button).boxShadow === 'none'
          )
        }, recovery)
        const paint = await selfSelectionPaint()
        if (recovery) healingPaint = paint
        assert.equal(paint.fill, recovery ? 'rgba(102, 218, 143, 0.5)' : 'rgba(108, 145, 198, 0.5)')
        assert.equal(paint.border, recovery ? 'rgb(102, 218, 143)' : 'rgb(108, 145, 198)')
        assert.equal(paint.shadow, 'none', 'Legacy highlights must not add a second tint')
        const expectedTexture = paint.terrace
          ? {
              'arcane-lake': 'arcane-lake-terrace-v01.webp',
              'spellwater-flats': 'spellwater-flats-arena-v01.webp',
              'frostmere-shelf': 'frostmere-shelf-arena-v01.webp',
              'emberreach-shelf': 'emberreach-shelf-arena-v01.webp',
            }[paint.scenery]
          : 'terrace-stone-anime-v01.webp'
        assert.ok(expectedTexture && paint.texture.includes(expectedTexture), JSON.stringify(paint))
        assert.equal(paint.position, 'relative', 'Buff tiles retain normal board layout')
        assert.equal(paint.pointerEvents, 'auto', 'Buff tiles remain available to mouse and touch')
      }
      const buffPaint = await selfSelectionPaint()
      await command('guard').click()
      await page.waitForFunction(
        () =>
          document.querySelector('[data-battle-command="guard"]')?.getAttribute('aria-pressed') ===
            'true' ||
          document
            .querySelector('[data-battle-layout="refined"]')
            ?.getAttribute('data-battle-action-mode') === 'recover',
      )
      assert.deepEqual(
        await selfSelectionPaint(),
        healingPaint,
        'Current HP Recovery uses the same green treatment as other self recovery',
      )
      assert.notDeepEqual(
        healingPaint,
        buffPaint,
        'Recovery and pure self buffs retain distinct treatments',
      )
      assert.deepEqual(await commits(), [], 'Switching support selections submits no command')
      await command('inspect').click()
      await tile('Ally 1').click()
      await tile('Recruit 2').click()
      await expectName(enemy, 'Recruit 2')
      await expectName(local, 'Ally 1')
      for (const action of ['guard', 'finish']) {
        await command(action).click()
        await expectName(local, 'Zei')
        await command('inspect').click()
        await tile('Ally 1').click()
        await expectName(local, 'Ally 1')
      }
      await command('move').click()
      await expectName(local, 'Zei')
      await command('inspect').click()
      await tile('Ally 1').click()
      await expectName(local, 'Ally 1')
      assert.equal(
        await page.getByRole('dialog').count(),
        0,
        'Map inspection updates rail without intercepting click',
      )
      await local.getByRole('button', { name: 'Inspect Ally 1', exact: true }).click()
      const inspector = page.getByRole('dialog', { name: 'Ally 1 battle details', exact: true })
      await inspector.waitFor()
      assert.match(await inspector.innerText(), /90\/100/)
      const [background, theme] = await inspector.evaluate((element) => {
        const probe = document.createElement('span')
        probe.style.backgroundImage = 'var(--av-popup-ink-background)'
        element.append(probe)
        const backgrounds = [
          getComputedStyle(element).backgroundImage,
          getComputedStyle(probe).backgroundImage,
        ]
        probe.remove()
        return backgrounds
      })
      assert.match(theme, /^radial-gradient\(/)
      assert.equal(background, theme)
      await page.keyboard.press('Escape')
      await expectName(local, 'Zei')
      await page.waitForFunction(() =>
        document.activeElement?.matches('main[data-battle-keyboard-focus-root="true"]'),
      )
      await page.keyboard.press('Digit1')
      await page.waitForFunction(
        () =>
          document
            .querySelector('[data-battle-command="move"]')
            ?.getAttribute('data-battle-active') === 'true',
      )
      const focusedTile = tile('Ally 1')
      await focusedTile.focus()
      await page.keyboard.press('Escape')
      await page.waitForFunction(() =>
        document.activeElement?.matches('main[data-battle-keyboard-focus-root="true"]'),
      )
      assert.equal(
        await focusedTile.evaluate((node) => getComputedStyle(node).outlineStyle),
        'none',
        'Escape leaves no browser focus rectangle on map assets',
      )
      await command('inspect').click()
      await tile('Ally 1').click()
      await expectName(local, 'Ally 1')
      await command('attack').click()
      await expectName(local, 'Zei')
      await page.locator('[data-battle-range-forecast="enemy-one"]').waitFor()
      await page.locator('[data-battle-range-forecast="enemy-two"]').waitFor()
      assert.match(
        await page.locator('[data-battle-range-forecast="enemy-one"]').innerText(),
        /Hit 69%.*17 dmg/,
      )
      assert.match(
        await page.locator('[data-battle-range-forecast="enemy-two"]').innerText(),
        /Hit 42%.*9 dmg/,
      )
      assert.equal(await page.locator('[data-battle-range-forecast="ally"]').count(), 0)
      const geometry = await page.locator('[data-battle-range-forecast]').evaluateAll((cards) =>
        cards.map((card) => {
          const bounds = card.getBoundingClientRect()
          const portrait = card.firstElementChild.getBoundingClientRect()
          const name = card.querySelector('strong').getBoundingClientRect()
          const outcome = card.lastElementChild.getBoundingClientRect()
          return {
            width: bounds.width,
            portraitWidth: portrait.width,
            portraitHeight: portrait.height,
            portraitTop: portrait.top,
            portraitBottom: portrait.bottom,
            nameTop: name.top,
            outcomeBottom: outcome.bottom,
          }
        }),
      )
      assert.equal(geometry.length, 2)
      for (const target of geometry) {
        assert.ok(target.width >= 32, 'Target card retains room for its larger portrait')
        assert.ok(
          target.portraitWidth >= 31.5 && target.portraitHeight >= 31.5,
          'Forecast portraits retain the approved 32px size',
        )
        assert.ok(
          target.portraitTop <= target.nameTop + 1 &&
            target.portraitBottom >= target.outcomeBottom - 1,
          'Portrait spans both information lines',
        )
      }
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        false,
        'Forecasts do not create horizontal page overflow',
      )
      await page.screenshot({
        path: resolve(output, `${mode}-${viewport.width}-forecasts.png`),
        fullPage: true,
      })

      await tile('Ally 1').click()
      await expectName(local, 'Zei')
      assert.deepEqual(
        await commits(),
        [],
        'Enemy attack cannot execute on an allied inspection click',
      )
      await tile('Recruit 2').click()
      await page.waitForFunction(() =>
        window.calls.some((call) => /\/(commit|intents)$/.test(call.path)),
      )
      const attack = (await commits())[0]
      assert.equal(attack.body.intent.target.combatantId, 'enemy-two')
      assert.equal(
        await page.evaluate(
          () => window.fixtureBattle.snapshot.tactical.battle.currentTurn.combatantId,
        ),
        'character:player',
      )
      await expectName(enemy, 'Recruit 2')
      await command('move').click()
      await expectName(local, 'Zei')
      await page
        .locator('#battlefield')
        .getByRole('button', { name: /^Tile 4, 3;/ })
        .click()
      await page.waitForFunction(() =>
        window.calls.some((call) => call.body?.intent?.kind === 'move'),
      )
      const move = (await commits()).find((call) => call.body?.intent?.kind === 'move')
      assert.deepEqual(
        move.body.intent.path[0],
        { x: 3, y: 3 },
        'Movement always starts from local character',
      )
      await expectName(local, 'Zei')
      await command('inspect').click()
      await tile('Ally 1').click()
      await expectName(local, 'Ally 1')
      await page.evaluate(() => window.advanceBattle())
      await expectName(local, 'Zei')
      await command('inspect').click()
      await tile('Ally 1').click()
      await expectName(local, 'Ally 1')
      await page.evaluate(() => window.advanceBattle('ally'))
      await expectName(local, 'Zei')
      await expectName(enemy, 'Recruit 2')
      await tile('Ally 1').click()
      await expectName(local, 'Ally 1')
      assert.equal(
        await command('attack').isDisabled(),
        true,
        'Viewing active ally does not acquire command authority',
      )
      await page.screenshot({
        path: resolve(output, `${mode}-${viewport.width}.png`),
        fullPage: true,
      })
      await page.close()
      console.log(
        `${mode} ${viewport.width}: ally inspection, restoration, enemy targeting and local authority passed`,
      )
    }
  }

  for (const mode of ['pve', 'pvp', 'spectator']) {
    for (const viewport of [
      { width: 1366, height: 768 },
      { width: 390, height: 844 },
    ]) {
      const page = await browser.newPage({
        viewport,
        isMobile: viewport.width < 821,
        hasTouch: viewport.width < 821,
      })
      page.setDefaultTimeout(10000)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(server.resolvedUrls.local[0] + `?mode=${mode}&summon=1`)
      if (mode === 'spectator') await page.getByRole('button', { name: /^Inspect$/ }).click()
      else await page.locator('[data-battle-command="inspect"]').click()
      const tile = page
        .locator('#battlefield')
        .getByRole('button', { name: /occupied by Verdant Stalker/ })
      await tile.click()
      // Map selection updates the rail; the rail opens the full inspect popup.
      const inspect = page.getByRole('button', { name: 'Inspect Verdant Stalker', exact: true })
      if (await inspect.count()) await inspect.click()
      const parent = page.getByRole('dialog', {
        name: 'Verdant Stalker battle details',
        exact: true,
      })
      await parent.waitFor()
      const cards = parent.locator('[data-summon-ability]')
      assert.equal(
        await cards.count(),
        2,
        'Both pinned summon abilities use standard characteristics',
      )
      assert.deepEqual(await cards.locator('strong').allTextContents(), [
        'Thorn Rake',
        'Verdant Mend',
      ])
      for (const card of await cards.all()) {
        assert.equal(
          await card.locator('dt, dd, p').count(),
          0,
          'Parameters and prose live only in the information popout',
        )
        assert.equal(await card.getByRole('button').textContent(), '!')
      }
      const trigger = parent.getByRole('button', { name: 'About Thorn Rake', exact: true })
      assert.equal(await trigger.textContent(), '!')
      if (viewport.width < 821) await trigger.tap()
      else await trigger.hover()
      const reader = page.getByRole('dialog', { name: 'Thorn Rake', exact: true })
      await reader.waitFor()
      assert.deepEqual(await reader.locator('dt').allTextContents(), [
        'Skill Type',
        'Cost',
        'Cooldown',
        'Requirements',
        'Effects',
        'Target Method',
        'Target Elevation',
        'Line of Sight',
      ])
      assert.match(await reader.innerText(), /45 AP/)
      assert.match(await reader.innerText(), /Skill power ranges from 1 to 20/)
      assert.equal(
        await reader.evaluate((panel) => {
          const r = panel.getBoundingClientRect()
          return panel.contains(document.elementFromPoint(r.left + 12, r.top + 12))
        }),
        true,
        'The nested reader is painted above the summon inspect dialog',
      )
      await page.screenshot({
        path: resolve(output, `summon-${mode}-${viewport.width}.png`),
        fullPage: true,
      })
      // Pin the desktop hover reader before exercising keyboard focus and dismissal.
      if (viewport.width >= 821) await trigger.click()
      await page.keyboard.press('Escape')
      await reader.waitFor({ state: 'detached' })
      assert.equal(await parent.isVisible(), true, 'First Escape closes only the ability reader')
      await parent.getByRole('button', { name: 'About Verdant Mend', exact: true }).click()
      const mend = page.getByRole('dialog', { name: 'Verdant Mend', exact: true })
      await mend.waitFor()
      const mendText = await mend.innerText()
      assert.match(mendText, /4% of the target’s maximum HP/)
      assert.match(mendText, /fixed when cast/)
      assert.equal(await page.locator('[data-battle-info-panel]').count(), 1)
      await page.keyboard.press('Escape')
      await mend.waitFor({ state: 'detached' })
      await page.keyboard.press('Escape')
      await parent.waitFor({ state: 'detached' })
      assert.deepEqual(
        await page.evaluate(() =>
          window.calls.filter((call) => /\/(commit|intents|final-turn)$/.test(call.path)),
        ),
        [],
        'Summon reading never submits a battle command',
      )
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
        false,
      )
      await page.close()
      console.log(
        `summon ${mode} ${viewport.width}: standard characteristics, hover/tap details, nested layering and dismissal passed`,
      )
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
  await fs.rm(fixture, { recursive: true, force: true })
}
