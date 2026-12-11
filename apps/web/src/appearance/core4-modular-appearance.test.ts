import { expect, it } from 'vitest'
import { core4HairVisible, wearCore4CharacterDesign } from './core4-character-layers'
import { liveCharacterAppearanceUrl } from './appearance-live'
import {
  appearanceBlueprintFromId,
  appearanceManifestFromImageUrl,
  compileAppearanceManifest,
  isPlayerAppearanceBlueprint,
  modularAppearanceBlueprint,
  paintedPlayerAppearanceBlueprint,
  parseAppearanceBlueprint,
} from './appearance-manifest'
import { defaultPaintedLookForGender } from './appearance-painted-looks'
import { renderAppearanceAsset } from './appearance-svg'

it('saves independently chosen layers through the same portrait, world and battle manifest', () => {
  const look = defaultPaintedLookForGender('feminine')
  const changed = wearCore4CharacterDesign({ ...look, hairDye: 'silver' }, 'outerwear', 'pine')
  const modular = modularAppearanceBlueprint({
    ...changed,
    clothColor: 'cedar',
    faceId: 'fitpinescout',
  })
  const manifest = compileAppearanceManifest(modular)
  expect(manifest.blueprint).toMatchObject({
    outerwear: 'pine',
    clothColor: 'cedar',
    hairDye: 'silver',
  })
  expect(manifest.neutralUrl).toMatch(/^\/api\/media\/appearance\/8\//)
  expect(appearanceManifestFromImageUrl(manifest.neutralUrl)).toEqual(manifest)
  expect(liveCharacterAppearanceUrl(manifest.neutralUrl)).toBe(manifest.neutralUrl)
  expect(manifest.motionAtlas).toMatch(/\/8\/.*\/illustrated-motion-v3\.svg$/)
  expect(manifest.worldMotionAtlas).toMatch(/\/8\/.*\/world-motion-v1\.webp$/)
  expect(isPlayerAppearanceBlueprint(parseAppearanceBlueprint(modular))).toBe(true)
  expect(isPlayerAppearanceBlueprint(paintedPlayerAppearanceBlueprint(look))).toBe(false)
  expect(parseAppearanceBlueprint({ ...modular, hairstyle: 'spiked' })).toBeNull()
  expect(parseAppearanceBlueprint({ ...modular, fabricatedLayer: 'hair' })).toBeNull()
  expect(appearanceBlueprintFromId('unknown.look', 8)).toBeNull()
})

it('covers a modular hair layer under a hood while retaining its recipe and dyes', () => {
  const base = { ...defaultPaintedLookForGender('feminine'), hairDye: 'copper' as const }
  const hat = modularAppearanceBlueprint({ ...base, headwear: 'hunterhood' })
  const uncover = modularAppearanceBlueprint(wearCore4CharacterDesign(hat, 'headwear', 'circlet'))
  expect(core4HairVisible(hat)).toBe(false)
  expect(core4HairVisible(uncover)).toBe(true)
  expect(uncover.hairDye).toBe('copper')
  const hooded = renderAppearanceAsset(hat, 'neutral', true)
  const circlet = renderAppearanceAsset(uncover, 'neutral', true)
  expect(hooded).toContain('<svg')
  expect(hooded).not.toContain('painted-root-hair')
  expect(circlet).toContain('painted-root-hair')
})
