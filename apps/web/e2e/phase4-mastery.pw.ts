import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { PV1F_BASIC_ATTACK_COST, PV1F_RECOVER_COST } from '@aurevane/game-core/combat/pv1f-skills'
import {
  PV1F_RECOVER_PERCENT,
  PV1F_RECOVERY_COOLDOWN,
} from '@aurevane/game-core/combat/pv1f-action-economy'
import { readSkillCooldown } from '@aurevane/game-core/combat/skill-cooldowns'
import type { BattleSessionView } from '../src/server/battle/battle-session-service'
import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'

test.use({ trace: 'on' })

test('earns Mastery through a UI victory, claims once, reloads and retries without duplicate XP', async ({
  page,
}, testInfo) => {
  const localSupabaseUrl = process.env.SUPABASE_TEST_API_URL ?? 'http://127.0.0.1:54321'
  test.skip(
    testInfo.project.name !== 'desktop-chromium',
    'One complete acquisition run; responsive roster/media flows run on all viewports.',
  )
  test.skip(
    process.env.AUREVANE_ENV !== 'local' ||
      process.env.NEXT_PUBLIC_SUPABASE_URL !== localSupabaseUrl,
    'The acquisition fixture is strictly local CI; production testing grants are preserved.',
  )
  test.setTimeout(300000)
  page.setDefaultTimeout(15000)
  const suffix = Date.now()
    .toString()
    .split('')
    .map((digit) => String.fromCharCode(97 + Number(digit)))
    .join('')
  const email = `p4-earned-${Date.now()}@example.com`
  await provisionAccountAndEnterCharacter({
    page,
    email,
    password: 'P4-earned-local-fixture-2026!',
    characterName: `Earned ${suffix}`,
  })
  const container = execFileSync(
    'docker',
    ['ps', '--filter', 'name=supabase_db_', '--format', '{{.Names}}'],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')[0]!
  expect(container).toMatch(/^supabase_db_/)
  // Prepare only this newly-created local account at 250 XP. No battle, win,
  // command history or reward is injected; all subsequent gameplay uses the UI.
  execFileSync(
    'docker',
    ['exec', '-i', container, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    {
      input: `begin; do $$ declare c uuid; begin
      select character.id into strict c from public.characters character join auth.users account on account.id=character.user_id where account.email='${email}';
      delete from app_private.character_discipline_masteries where character_id=c;
      update app_private.character_discipline_progress set mastery_xp=0,demonstrated_skills='{}' where character_id=c;
      update app_private.character_discipline_progress set mastery_xp=250 where character_id=c and discipline_id='vanguard';
      if app_private.discipline_release_unlocked_v1(c,'bastion') then raise exception 'Fixture already earned Bastion'; end if;
    end $$; commit;`,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    },
  )
  await page.reload()
  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  await page.getByRole('button', { name: /Manage Techniques/ }).click()
  const techniques = page.getByRole('dialog', { name: 'Techniques', exact: true })
  const list = page.getByTestId('learned-skill-list')
  for (const name of ['Forceful Strike', 'Brace', 'Shield Bash']) {
    const checkbox = list
      .locator('article')
      .filter({ has: page.getByText(name, { exact: true }) })
      .getByRole('checkbox')
    if (await checkbox.isChecked()) continue
    const saved = page.waitForResponse(
      (r) => r.url().endsWith('/api/character/build/skills') && r.request().method() === 'PUT',
    )
    await checkbox.check()
    expect((await saved).status()).toBe(200)
  }
  // The trial uses HP Recovery. Exercise real Support writes by changing away
  // from its default first, then saving it again through the single Support slot.
  const capacity = await techniques.getByTestId('skill-capacity').textContent()
  expect(capacity).toBeTruthy()
  await expect(techniques.getByRole('radio', { name: 'HP Recovery', exact: true })).toBeChecked()
  for (const name of ['MP Recovery', 'HP Recovery']) {
    const supportSaved = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/character/build/support-action') &&
        response.request().method() === 'POST',
    )
    await techniques.getByRole('radio', { name, exact: true }).check()
    expect((await supportSaved).status()).toBe(200)
    await expect(techniques.getByRole('radio', { name, exact: true })).toBeChecked()
    await expect(
      techniques.getByRole('radiogroup', { name: 'Support Action' }).locator('input:checked'),
    ).toHaveCount(1)
    await expect(techniques.getByTestId('skill-capacity')).toHaveText(capacity!)
  }
  await techniques.getByRole('button', { name: 'Close', exact: true }).click()
  await page.goto('/game/battle')
  await page.getByLabel('Battle mode').selectOption('mastery-trial')
  const created = page.waitForResponse(
    (r) => r.url().endsWith('/api/battles') && r.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Enter Battle', exact: true }).click()
  const creation = await created
  expect(creation.status()).toBeLessThan(300)
  let battle: BattleSessionView = (await creation.json()).battle
  const root = page.locator("main[data-unified-battle='true'][data-battle-kind='pve']")
  await expect(root).toBeVisible()
  const finish = root.getByRole('button', { name: /^End Turn,/ })
  await expect(root).toHaveAttribute('data-local-turn', 'true')
  await expect(finish).toBeEnabled({ timeout: 15000 })
  // Initiative may give the Recruit the opening turn. Read the canonical state
  // after that automatic handoff instead of reusing the creation snapshot.
  const current = await page.request.get(`/api/battles/${battle.battleSessionId}`)
  expect(current.status()).toBe(200)
  battle = (await current.json()).battle
  const playerId = battle.snapshot.tactical.battle.combatants.find(
    (unit) => unit.teamId === 'players',
  )!.id
  const enemyId = battle.snapshot.tactical.battle.combatants.find(
    (unit) => unit.teamId === 'opponents',
  )!.id
  expect(battle.snapshot.tactical.battle.currentTurn!.combatantId).toBe(playerId)
  let skillCommands = 0
  let braced = false
  const commit = async (
    target = root.getByRole('button', { name: new RegExp(`occupied by Earned ${suffix}`) }),
  ) => {
    const response = page.waitForResponse(
      (r) => r.url().endsWith('/intents') && r.request().method() === 'POST',
    )
    await target.click()
    const result = await response
    expect(result.status()).toBe(200)
    battle = (await result.json()).battle
    return result.request().postDataJSON().intent
  }
  for (
    let command = 0;
    command < 100 && battle.snapshot.tactical.battle.lifecycle === 'active';
    command++
  ) {
    await expect(finish).toBeEnabled({ timeout: 15000 })
    const tactical = battle.snapshot.tactical
    const player = tactical.placements.find((unit) => unit.combatantId === playerId)!.position
    const enemy = tactical.placements.find((unit) => unit.combatantId === enemyId)!.position
    // The accessible board uses one-based coordinates; snapshots use zero-based.
    const enemyTile = root.getByRole('button', {
      name: new RegExp(`^Tile ${enemy.x + 1}, ${enemy.y + 1};.*occupied by`),
    })
    await expect(root).toHaveAttribute('data-local-turn', 'true')
    await expect(enemyTile).toBeVisible()
    await expect(
      root.getByRole('button', {
        name: new RegExp(`^Tile ${player.x + 1}, ${player.y + 1};.*occupied by Earned ${suffix}`),
      }),
    ).toBeVisible()
    const distance = Math.abs(player.x - enemy.x) + Math.abs(player.y - enemy.y)
    const actor = tactical.battle.combatants.find((unit) => unit.id === playerId)!
    const ap = actor.temporaryResources.find(
      (resource) => resource.key === 'pv1f.action-economy',
    )!.current
    // A response can arrive before React renders its board/AP state. Follow the
    // committed budget and wait for its visible projection before the next input.
    await expect(
      root.getByRole('progressbar', { name: 'Action Economy remaining' }),
    ).toHaveAttribute('aria-valuenow', String(ap))
    if (!braced && distance === 1 && ap >= 35) {
      await root.getByRole('button', { name: 'Selected Brace, 35 AP', exact: true }).click()
      await commit()
      braced = true
      skillCommands++
      continue
    }
    // Survive through normal inputs, observing the shared two-turn recovery cooldown.
    // No HP, AP, placements or victory state is injected into the acquisition run.
    if (
      skillCommands >= 3 &&
      actor.hp <= Math.floor((actor.maxHp * 2) / 3) &&
      ap >= PV1F_RECOVER_COST &&
      !readSkillCooldown(actor, PV1F_RECOVERY_COOLDOWN).active
    ) {
      await root.focus()
      await page.keyboard.press('KeyR')
      await expect(root).toHaveAttribute('data-battle-action-mode', 'recover')
      expect(await commit()).toMatchObject({
        kind: 'action',
        actionId: 'basic.recover',
        target: { kind: 'self' },
      })
      const healed = battle.snapshot.tactical.battle.combatants.find(
        (unit) => unit.id === playerId,
      )!
      expect(healed.hp).toBe(
        Math.min(actor.maxHp, actor.hp + Math.round((actor.maxHp * PV1F_RECOVER_PERCENT) / 100)),
      )
      expect(
        healed.temporaryResources.find((resource) => resource.key === 'pv1f.action-economy')!
          .current,
      ).toBe(ap - PV1F_RECOVER_COST)
      continue
    }
    const nextPrimarySkillCost = 45
    if (
      distance === 1 &&
      ap >= (skillCommands < 3 ? nextPrimarySkillCost : PV1F_BASIC_ATTACK_COST)
    ) {
      if (skillCommands === 1) {
        await root
          .getByRole('button', { name: 'Selected Forceful Strike, 45 AP', exact: true })
          .click()
      } else if (skillCommands === 2) {
        await root.getByRole('button', { name: 'Selected Shield Bash, 45 AP', exact: true }).click()
      } else {
        // Reuse ready equipped attacks, including Shield Bash's protection, instead
        // of abandoning the build after its three required demonstrations.
        const readyAttack = ['Shield Bash', 'Forceful Strike'].find(
          (name) =>
            ap >= nextPrimarySkillCost &&
            !actor.temporaryResources.some(
              (resource) =>
                resource.key ===
                  `p3.skill-cooldown.vanguard.${name === 'Shield Bash' ? 'shield-bash' : 'forceful-strike'}` &&
                resource.current > 0,
            ),
        )
        if (readyAttack) {
          await root
            .getByRole('button', { name: `Selected ${readyAttack}, 45 AP`, exact: true })
            .click()
        } else {
          await root.locator('[data-battle-command="attack"]').click()
        }
      }
      await expect(enemyTile).toHaveAttribute('data-target', 'enemy')
      await commit(enemyTile)
      if (skillCommands < 3) skillCommands++
      continue
    }
    if (distance > 1 && ap >= 20 && tactical.battle.currentTurn!.movementRemaining > 0) {
      await root.locator('[data-battle-command="move"]').click()
      const destination = await root.locator('button[data-reachable]').evaluateAll(
        (tiles, target) =>
          tiles
            .map((tile) => ({
              label: tile.getAttribute('aria-label') ?? '',
              xy: (tile.getAttribute('aria-label') ?? '').match(/^Tile (\d+), (\d+)/),
            }))
            .filter((tile) => tile.xy && !tile.label.includes('occupied by'))
            .map((tile) => ({
              label: tile.label,
              distance:
                Math.abs(Number(tile.xy![1]) - 1 - target.x) +
                Math.abs(Number(tile.xy![2]) - 1 - target.y),
            }))
            .sort((a, b) => a.distance - b.distance)[0] ?? null,
        enemy,
      )
      if (destination && destination.distance < distance) {
        await commit(root.getByRole('button', { name: destination.label, exact: true }))
        continue
      }
    }
    const ended = page.waitForResponse(
      (r) => r.url().endsWith('/final-turn') && r.request().method() === 'POST',
    )
    const recruited = page.waitForResponse(
      (r) => r.url().endsWith('/recruit-turn') && r.request().method() === 'POST',
    )
    await finish.click()
    // The desktop cockpit presents board-facing controls; use its supported
    // keyboard shortcut, as the shared turn-handoff regression tests do.
    await finish.press('KeyD')
    expect((await ended).status()).toBe(200)
    const turn = await recruited
    expect(turn.status()).toBe(200)
    battle = (await turn.json()).battle
  }
  console.log(
    'mastery-trial-result',
    JSON.stringify({
      version: battle.battleVersion,
      lifecycle: battle.snapshot.tactical.battle.lifecycle,
      round: battle.snapshot.tactical.battle.round,
      skillCommands,
      combatants: battle.snapshot.tactical.battle.combatants,
    }),
  )
  expect(skillCommands).toBeGreaterThanOrEqual(3)
  const result = page.getByTestId('battle-result-overlay')
  await expect(result.getByRole('heading', { name: 'Victory', exact: true })).toBeVisible()
  const claim = page.waitForResponse(
    (r) => r.url().endsWith('/mastery') && r.request().method() === 'POST',
  )
  await result.getByRole('button', { name: 'Claim Mastery', exact: true }).click()
  const awarded = await claim
  expect(awarded.status()).toBe(200)
  expect((await awarded.json()).mastery).toMatchObject({
    awardedXp: 50,
    xp: 300,
    stage: 3,
    replayed: false,
  })
  await expect(result).toContainText('+50 Mastery XP')
  await page.reload()
  const retry = page.waitForResponse(
    (r) => r.url().endsWith('/mastery') && r.request().method() === 'POST',
  )
  await result.getByRole('button', { name: 'Claim Mastery', exact: true }).click()
  expect((await (await retry).json()).mastery).toMatchObject({ xp: 300, replayed: true })
  await expect(result).toContainText('Already claimed')
  await testInfo.attach('phase4-earned-mastery', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  await page.getByRole('button', { name: /Manage Disciplines/ }).click()
  const management = page.getByRole('dialog', { name: 'Discipline Management' })
  const mastery = await page.evaluate(async () => {
    const response = await fetch('/api/character/mastery')
    return { status: response.status, body: await response.json() }
  })
  expect(mastery.status).toBe(200)
  expect(mastery.body.atlas.entries).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ disciplineId: 'bastion', releaseEligible: true }),
    ]),
  )
  await management.getByRole('button', { name: 'Edit Primary Discipline', exact: true }).click()
  await expect(
    management
      .getByRole('region', { name: 'Primary Discipline library', exact: true })
      .getByRole('button', { name: 'Select Steel Vigil as Primary Discipline', exact: true }),
  ).toHaveCount(1)
})
