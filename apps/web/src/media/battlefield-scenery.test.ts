import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import {
  battlefieldSceneryId,
  battlefieldSceneryStyle,
  worldBattlefieldScenery,
} from './battlefield-scenery'

it('maps major public regions to distinct, local battle scenes', () => {
  const regions = [
    'aureth-crown',
    'verdant-expanse',
    'frostmere',
    'emberreach',
    'hollow-coast',
    'glasswind-desert',
    'starfall-highlands',
    'umbral-march',
    'asterwake',
  ]
  const scenes = regions.map((regionId) => worldBattlefieldScenery({ regionId }))
  expect(new Set(scenes).size).toBe(regions.length)
  for (const scene of scenes) {
    const style = battlefieldSceneryStyle(scene) as Record<string, string>
    const path = /^url\("(\/media\/art\/battle\/[^"]+)\.webp"\)$/.exec(
      style['--av-current-battlefield']!,
    )
    expect(path).not.toBeNull()
    expect(existsSync(resolve('public', `.${path![1]}.webp`))).toBe(true)
  }
})

it('gives each Battle Hall session a repeatable choice across the four arenas', () => {
  const choices = Array.from({ length: 32 }, (_, i) => battlefieldSceneryId(`hall:${i}`))
  expect(new Set(choices).size).toBe(4)
  expect(choices).toEqual(Array.from({ length: 32 }, (_, i) => battlefieldSceneryId(`hall:${i}`)))
  expect(battlefieldSceneryId('hall:0', 'emberreach-shelf')).toBe('emberreach-shelf')
})

it('uses one public scene for all concealed landscapes and handles older encounter records', () => {
  expect(worldBattlefieldScenery({ regionId: 'frostmere', warpedTheme: 'amethyst' })).toBe(
    worldBattlefieldScenery({ regionId: 'emberreach', warpedTheme: 'ashen' }),
  )
  expect(battlefieldSceneryId('older-world-npc-battle', undefined, 'npc')).toBe('arcane-lake')
  expect(battlefieldSceneryId('older-realm-battle', undefined, 'realm')).toBe('umbral-march')
})
