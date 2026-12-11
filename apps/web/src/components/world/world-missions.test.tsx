import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import { projectWorld } from '@/server/world/world-service'
import { FRONTIER_APPROACH } from '@/world/catalog'
import { newWorldState } from '@/world/travel'
import { VERDANT_SETTLEMENT } from '@/server/world/world-objectives'
import type { WorldView } from '@/world/types'
import { WorldMissions } from './world-missions'

const render = (view: WorldView) =>
  renderToStaticMarkup(
    createElement(WorldMissions, {
      view,
      disabled: false,
      send: vi.fn(),
      stopMoving: vi.fn(),
      openConversation: vi.fn(),
    }),
  )
describe('mission status and authoritative turn-in', () => {
  it('offers Active and Completed filters and omits already recorded quests from Active', () => {
    const state = { ...newWorldState(), completedObjectives: ['eastern-watch'] }
    const markup = render(projectWorld(state, [], 1000))
    expect(markup).toContain('Mission status')
    expect(markup).toContain('Active')
    expect(markup).toContain('Completed')
    expect(markup).not.toContain('The Eastern Watch')
    expect(markup).not.toContain('Tracked Quests')
    expect(markup).toContain('Hinterland Patrol')
  })
  it('routes local quest actions through the conversation before any reply can be sent', () => {
    const state = {
      ...newWorldState(),
      position: VERDANT_SETTLEMENT,
      objectiveProgress: { 'eastern-watch': 'ready' as const },
    }
    const ready = projectWorld(state, [], 1000)
    expect(render(ready)).toContain('Talk to Tamsin Reed (Watch Officer)')
    expect(render(ready)).not.toContain('Complete quest')
    expect(render({ ...ready, interactions: [] })).not.toContain(
      'Talk to Tamsin Reed (Watch Officer)',
    )
    expect(render({ ...ready, interactions: [] })).not.toContain('Complete quest')
    expect(render(projectWorld(newWorldState(), [], 1000))).not.toContain('Complete quest')
    expect(
      render(projectWorld({ ...state, completedObjectives: ['eastern-watch'] }, [], 1000)),
    ).not.toContain('Complete quest')
  })
})

it.each(['claim-restoration', 'claim-hunt-reward'] as const)(
  'uses local %s instead of auto-pathing to the current giver',
  (actionId) => {
    const view = projectWorld(newWorldState(), [], 1000)
    const id = 'quest-run-44444444-4444-4444-8444-444444444444'
    const quest = {
      id,
      name: 'Reserved sword',
      description: 'Collect your reserved sword.',
      kind: 'quest',
      autoPath: true,
      guidance: 'exact',
      destination: view.position,
      completed: false,
      progress: 'ready',
    } as const
    const markup = render({
      ...view,
      objectives: [quest],
      interactions: [
        {
          id,
          objectiveId: id,
          title: quest.name,
          speaker: 'Restoration Smith',
          body: 'The sword is ready.',
          progress: 'ready',
          actionId,
          actionLabel:
            actionId === 'claim-restoration' ? 'Collect Cinderwake' : 'Collect Character XP',
        },
      ],
    })
    expect(markup).toContain('Talk to Restoration Smith')
    expect(markup).not.toContain('Start Auto-path')
    expect(render({ ...view, objectives: [quest], interactions: [] })).toContain('Start Auto-path')
  },
)

it('shows Archive provenance and reveals the set reconstruction only after both sources', () => {
  const state = { ...newWorldState(), position: FRONTIER_APPROACH }
  expect(render(projectWorld(state, [], 1000))).not.toContain('aria-label="Archive"')

  const surveyed = { ...state, completedObjectives: ['last-survey'] }
  const partial = render(projectWorld(surveyed, [], 1000))
  expect(partial).toContain('aria-label="Archive"')
  expect(partial).toContain('Last reliable survey')
  expect(partial).toContain('1 of 2 sources recorded')
  expect(partial).toContain('Umbral March · Field survey')
  expect(partial).not.toContain('Weathered Observatory')
  expect(partial).not.toContain('Current reconstruction')

  const complete = render(
    projectWorld(
      {
        ...surveyed,
        completedObjectives: ['last-survey', 'first-observation'],
        warpedDiscoveries: ['warped-observation-orchard'],
      },
      [],
      1000,
    ),
  )
  expect(complete).toContain('2 of 2 sources recorded')
  expect(complete).toContain('Current reconstruction')
  expect(complete).toContain('<h4>Weathered Observatory</h4>')
  expect(complete).toContain('Direct field observation')
  expect(complete).toContain('<h3>The Meteor Lily</h3>')
})
