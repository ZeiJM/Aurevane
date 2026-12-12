import { expect, it } from 'vitest'
import { layoutTravelActors, type SceneActor } from './new-engine-travel-scene'

const traveller = (id: number, x = 1): SceneActor => ({
  id: String(id),
  name: `Traveller ${id}`,
  image: null,
  point: { x, y: 1 },
})

it('keeps a shared landing on the native identity surface with the local name intact', () => {
  const self = { ...traveller(0), self: true }
  const peers = Array.from({ length: 100 }, (_, i) => traveller(i + 1))
  const npc = { ...traveller(101), npc: true }
  const { stacks, useIdentitySurface } = layoutTravelActors([...peers, npc, self])
  expect(useIdentitySurface).toBe(true)
  expect(stacks).toEqual([
    { actor: self, peers: 101 },
    { actor: npc, peers: 1 },
  ])
})

it('still switches to the bounded stage after 24 distinct portraits without dropping peers', () => {
  const actors = Array.from({ length: 100 }, (_, i) => traveller(i, i))
  expect(layoutTravelActors(actors.slice(0, 24)).useIdentitySurface).toBe(true)
  expect(layoutTravelActors(actors.slice(0, 25)).useIdentitySurface).toBe(false)
  const { stacks, useIdentitySurface } = layoutTravelActors(actors)
  expect(useIdentitySurface).toBe(false)
  expect(stacks).toHaveLength(100)
})
